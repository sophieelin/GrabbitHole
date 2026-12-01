import { type Collection, type Db, type Filter, MongoServerError, ObjectId, type UpdateFilter } from "mongodb";

export class SessionNotFound extends Error {}
export class SessionNotActive extends Error {}
export class ItemAlreadySet extends Error {}
export class ItemAlreadyAssociated extends Error {}
export class EmptyName extends Error {}

export type Session = string & { readonly __brand: "Session" };
export type Status = "ACTIVE" | "STOPPED";

const NO_SESSION = "There is no such session.";
const STOPPED = "This session has stopped.";

/*
 * Storage layout. A session's visited URLs are an array kept in the order each URL was first
 * recorded; `$addToSet` appends only URLs that are not already there. Each connection is its own
 * document, and a unique index on session, source, and destination enforces the rule that no two
 * connections share all three. A connection's ObjectId `_id` is used only to sort by when it was
 * recorded. A session's `started` time is likewise used only to sort a user's sessions; sessions
 * stored before it existed have none and sort last. A unique index on `item`, applied only to sessions that have one, enforces the rule
 * that each item belongs to at most one session.
 */

interface SessionDocument<User, Item, Folder = string> {
  _id: Session;
  user: User;
  status: Status;
  /** Absent on sessions stored before sessions had names, which read as the empty string. */
  name?: string;
  visited: string[];
  item?: Item;
  folder?: Folder;
  started?: Date;
}

interface ConnectionDocument {
  _id: ObjectId;
  session: Session;
  source: string;
  destination: string;
}

/** Preserves the paths between visited sources so users can understand how they discovered information during a browsing session. */
export class SessioningConcept<User extends string, Item extends string, Folder extends string = string> {
  private readonly sessions: Collection<SessionDocument<User, Item, Folder>>;
  private readonly connections: Collection<ConnectionDocument>;
  private indexes: Promise<unknown> | undefined;

  constructor(database: Db, name = "Sessioning") {
    const prefix = name.toLowerCase();
    this.sessions = database.collection(`${prefix}.sessions`);
    this.connections = database.collection(`${prefix}.connections`);
  }

  /** Creates the unique indexes once. If creating them fails, the next action tries again. */
  #ready() {
    this.indexes ??= Promise.all([
      this.connections.createIndex({ session: 1, source: 1, destination: 1 }, { unique: true }),
      this.sessions.createIndex({ item: 1 }, { unique: true, partialFilterExpression: { item: { $exists: true } } }),
    ]).catch((error: unknown) => {
        this.indexes = undefined;
        throw error;
      });
    return this.indexes;
  }

  async startSession({ user }: { user: User }) {
    const session = crypto.randomUUID() as Session;
    await this.sessions.insertOne({ _id: session, user, status: "ACTIVE", name: "", visited: [], started: new Date() });
    return { session };
  }

  async setItem({ session, item }: { session: Session; item: Item }) {
    await this.#ready();
    let updated;
    try {
      // Only a session without an item is updated, so a second setItem cannot replace the first.
      updated = await this.sessions.updateOne(
        { _id: session, item: { $exists: false } },
        { $set: { item } } as UpdateFilter<SessionDocument<User, Item, Folder>>,
      );
    } catch (error) {
      if (isDuplicate(error)) {
        throw new ItemAlreadyAssociated("This item is already associated with another session.");
      }
      throw error;
    }
    if (updated.matchedCount === 0) {
      const found = await this.sessions.findOne({ _id: session });
      if (found === null) throw new SessionNotFound(NO_SESSION);
      throw new ItemAlreadySet("This session already has an associated item.");
    }
    return {};
  }

  async recordVisit({ session, url, sourceUrl }: { session: Session; url: string; sourceUrl?: string }) {
    const linked = sourceUrl !== undefined && sourceUrl !== url;
    const urls = linked ? [url, sourceUrl] : [url];
    // Only an active session is updated, so a visit cannot slip in after the session stops.
    const updated = await this.sessions.findOneAndUpdate(
      { _id: session, status: "ACTIVE" },
      { $addToSet: { visited: { $each: urls } } } as UpdateFilter<SessionDocument<User, Item, Folder>>,
    );
    if (updated === null) await this.#refuse(session);
    if (linked) {
      await this.#ready();
      try {
        await this.connections.updateOne(
          { session, source: sourceUrl, destination: url },
          { $setOnInsert: { _id: new ObjectId() } },
          { upsert: true },
        );
      } catch (error) {
        // Two visits recording the same connection at once: the other one already added it.
        if (!isDuplicate(error)) throw error;
      }
    }
    return {};
  }

  async nameSession({ session, name }: { session: Session; name: string }) {
    const trimmed = name.trim();
    const found = await this.sessions.findOne({ _id: session });
    if (found === null) throw new SessionNotFound(NO_SESSION);
    if (trimmed === "") throw new EmptyName("A session's name cannot be empty.");
    await this.sessions.updateOne({ _id: session }, { $set: { name: trimmed } });
    return {};
  }

  async fileSession({ session, folder }: { session: Session; folder: Folder }) {
    const filed = await this.sessions.updateOne(
      { _id: session },
      { $set: { folder } } as UpdateFilter<SessionDocument<User, Item, Folder>>,
    );
    if (filed.matchedCount === 0) throw new SessionNotFound(NO_SESSION);
    return {};
  }

  async stopSession({ session }: { session: Session }) {
    const stopped = await this.sessions.findOneAndUpdate(
      { _id: session, status: "ACTIVE" },
      { $set: { status: "STOPPED" } },
    );
    if (stopped === null) await this.#refuse(session);
    return {};
  }

  /** Throws the refusal for a session that is not active: unknown, or already stopped. */
  async #refuse(session: Session): Promise<never> {
    const found = await this.sessions.findOne({ _id: session });
    if (found === null) throw new SessionNotFound(NO_SESSION);
    throw new SessionNotActive(STOPPED);
  }

  async _session({ session }: { session: Session }) {
    const found = await this.sessions.findOne({ _id: session });
    return found === null ? [] : [{ user: found.user, status: found.status }];
  }

  async _sessions({ user }: { user: User }) {
    const found = await this.sessions
      .find({ user } as Filter<SessionDocument<User, Item, Folder>>)
      .sort({ started: -1, _id: 1 })
      .toArray();
    return found.map(({ _id, status, name }) => ({ session: _id, status, name: name ?? "" }));
  }

  async _sessionsIn({ user, folder }: { user: User; folder: Folder }) {
    const found = await this.sessions
      .find({ user, folder } as Filter<SessionDocument<User, Item, Folder>>)
      .sort({ started: -1, _id: 1 })
      .toArray();
    return found.map(({ _id, status, name }) => ({ session: _id, status, name: name ?? "" }));
  }

  async _getItem({ session }: { session: Session }) {
    const found = await this.sessions.findOne({ _id: session });
    return found?.item === undefined ? [] : [{ item: found.item }];
  }

  async _getSessionByItem({ item }: { item: Item }) {
    const found = await this.sessions.findOne({ item } as Filter<SessionDocument<User, Item, Folder>>);
    return found === null ? [] : [{ session: found._id }];
  }

  async _visited({ session }: { session: Session }) {
    const found = await this.sessions.findOne({ _id: session });
    return found === null ? [] : found.visited.map((url) => ({ url }));
  }

  async _connections({ session }: { session: Session }) {
    const found = await this.connections.find({ session }).sort({ _id: 1 }).toArray();
    return found.map(({ source, destination }) => ({ source, destination }));
  }
}

/** 11000 is the code MongoDB gives a write that breaks a unique index. */
const isDuplicate = (error: unknown) => error instanceof MongoServerError && error.code === 11000;
