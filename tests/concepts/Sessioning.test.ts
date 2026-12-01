import { describe, expect, test } from "bun:test";
import {
  EmptyName,
  ItemAlreadyAssociated,
  ItemAlreadySet,
  type Session,
  SessionNotActive,
  SessionNotFound,
  SessioningConcept,
} from "../../src/concepts/Sessioning/Sessioning.ts";
import type { Graph } from "../../src/concepts/DiscoveryLinking/DiscoveryLinking.ts";
import type { User } from "../../src/concepts/Registering/Registering.ts";
import { testDatabase } from "../support/reusable/mongo.ts";
import { expectOneWinner } from "../support/reusable/race.ts";

const dylan = "dylan" as User;

const ARTICLE = "https://news.example/roman-concrete";
const MUSEUM = "https://museum.example/pantheon";
const PAPER = "https://journal.example/lime-clasts";
const MUSEUM_TOUR = "https://museum.example/tour";
const TIKTOK = "https://tiktok.example/video";

async function setup() {
  return { sessioning: new SessioningConcept<User, Graph>(await testDatabase()) };
}

describe("Sessioning", () => {
  test("its principle: Dylan's visits and the links he follows are recorded once each, and saved when he stops", async () => {
    const { sessioning } = await setup();
    const { session } = await sessioning.startSession({ user: dylan });
    expect(await sessioning._session({ session })).toEqual([{ user: dylan, status: "ACTIVE" }]);
    expect(await sessioning._visited({ session })).toEqual([]);

    await sessioning.recordVisit({ session, url: ARTICLE });
    await sessioning.recordVisit({ session, url: MUSEUM, sourceUrl: ARTICLE });
    await sessioning.recordVisit({ session, url: PAPER, sourceUrl: MUSEUM });
    // Another page on the museum's site, opened from the article in a new tab.
    await sessioning.recordVisit({ session, url: MUSEUM_TOUR, sourceUrl: ARTICLE });
    // Following the same link again duplicates neither the sources nor the connection.
    await sessioning.recordVisit({ session, url: MUSEUM, sourceUrl: ARTICLE });
    // A page whose origin is unknown is recorded without a connection.
    await sessioning.recordVisit({ session, url: TIKTOK });

    await sessioning.stopSession({ session });

    expect(await sessioning._session({ session })).toEqual([{ user: dylan, status: "STOPPED" }]);
    expect(await sessioning._visited({ session })).toEqual([
      { url: ARTICLE },
      { url: MUSEUM },
      { url: PAPER },
      { url: MUSEUM_TOUR },
      { url: TIKTOK },
    ]);
    expect(await sessioning._connections({ session })).toEqual([
      { source: ARTICLE, destination: MUSEUM },
      { source: MUSEUM, destination: PAPER },
      { source: ARTICLE, destination: MUSEUM_TOUR },
    ]);
  });

  test("_sessions lists only the user's own sessions, most recently started first", async () => {
    const { sessioning } = await setup();
    expect(await sessioning._sessions({ user: dylan })).toEqual([]);
    const { session: first } = await sessioning.startSession({ user: dylan });
    await sessioning.stopSession({ session: first });
    await Bun.sleep(2);
    const { session: second } = await sessioning.startSession({ user: dylan });
    await sessioning.startSession({ user: "amber" as User });

    expect(await sessioning._sessions({ user: dylan })).toEqual([
      { session: second, status: "ACTIVE", name: "" },
      { session: first, status: "STOPPED", name: "" },
    ]);
  });

  test("fileSession files a session in a folder, and _sessionsIn lists only the user's sessions there", async () => {
    const { sessioning } = await setup();
    const { session: first } = await sessioning.startSession({ user: dylan });
    await Bun.sleep(2);
    const { session: second } = await sessioning.startSession({ user: dylan });
    const { session: elsewhere } = await sessioning.startSession({ user: dylan });
    const { session: someoneElses } = await sessioning.startSession({ user: "amber" as User });
    await sessioning.fileSession({ session: first, folder: "roman" });
    await sessioning.fileSession({ session: second, folder: "roman" });
    await sessioning.fileSession({ session: elsewhere, folder: "greek" });
    await sessioning.fileSession({ session: someoneElses, folder: "roman" });

    expect(await sessioning._sessionsIn({ user: dylan, folder: "roman" })).toEqual([
      { session: second, status: "ACTIVE", name: "" },
      { session: first, status: "ACTIVE", name: "" },
    ]);

    // Filing it again moves it.
    await sessioning.fileSession({ session: elsewhere, folder: "roman" });
    expect(await sessioning._sessionsIn({ user: dylan, folder: "greek" })).toEqual([]);
  });

  test("fileSession refuses an unknown session with SESSION_NOT_FOUND", async () => {
    const { sessioning } = await setup();
    await expect(sessioning.fileSession({ session: "missing" as Session, folder: "roman" })).rejects.toThrow(SessionNotFound);
  });

  test("nameSession names a session, active or stopped, without surrounding spaces", async () => {
    const { sessioning } = await setup();
    const { session } = await sessioning.startSession({ user: dylan });
    await sessioning.nameSession({ session, name: "  Roman concrete  " });
    expect(await sessioning._sessions({ user: dylan })).toEqual([{ session, status: "ACTIVE", name: "Roman concrete" }]);

    await sessioning.stopSession({ session });
    await sessioning.nameSession({ session, name: "Pantheon" });
    expect(await sessioning._sessions({ user: dylan })).toEqual([{ session, status: "STOPPED", name: "Pantheon" }]);
  });

  test("nameSession refuses an empty name with EMPTY_NAME and an unknown session with SESSION_NOT_FOUND", async () => {
    const { sessioning } = await setup();
    const { session } = await sessioning.startSession({ user: dylan });
    await sessioning.nameSession({ session, name: "Kept" });

    await expect(sessioning.nameSession({ session, name: "   " })).rejects.toThrow(EmptyName);
    await expect(sessioning.nameSession({ session: "missing" as Session, name: "Any" })).rejects.toThrow(SessionNotFound);
    expect(await sessioning._sessions({ user: dylan })).toEqual([{ session, status: "ACTIVE", name: "Kept" }]);
  });

  test("a sourceUrl not yet visited is added to the visited URLs too", async () => {
    const { sessioning } = await setup();
    const { session } = await sessioning.startSession({ user: dylan });
    await sessioning.recordVisit({ session, url: MUSEUM, sourceUrl: ARTICLE });
    expect(await sessioning._visited({ session })).toEqual([{ url: MUSEUM }, { url: ARTICLE }]);
    expect(await sessioning._connections({ session })).toEqual([{ source: ARTICLE, destination: MUSEUM }]);
  });

  test("a sourceUrl equal to url records the visit without a connection", async () => {
    const { sessioning } = await setup();
    const { session } = await sessioning.startSession({ user: dylan });
    await sessioning.recordVisit({ session, url: ARTICLE, sourceUrl: ARTICLE });
    expect(await sessioning._visited({ session })).toEqual([{ url: ARTICLE }]);
    expect(await sessioning._connections({ session })).toEqual([]);
  });

  test("connections and visits belong to their own session", async () => {
    const { sessioning } = await setup();
    const { session: first } = await sessioning.startSession({ user: dylan });
    const { session: second } = await sessioning.startSession({ user: dylan });
    expect(second).not.toBe(first);
    await sessioning.recordVisit({ session: first, url: MUSEUM, sourceUrl: ARTICLE });
    await sessioning.recordVisit({ session: second, url: MUSEUM, sourceUrl: ARTICLE });
    expect(await sessioning._connections({ session: first })).toEqual([{ source: ARTICLE, destination: MUSEUM }]);
    expect(await sessioning._connections({ session: second })).toEqual([{ source: ARTICLE, destination: MUSEUM }]);
    await sessioning.stopSession({ session: first });
    await sessioning.recordVisit({ session: second, url: PAPER });
    expect(await sessioning._visited({ session: first })).toEqual([{ url: MUSEUM }, { url: ARTICLE }]);
  });

  test("a stopped session refuses visits and a second stop with SESSION_NOT_ACTIVE", async () => {
    const { sessioning } = await setup();
    const { session } = await sessioning.startSession({ user: dylan });
    await sessioning.recordVisit({ session, url: ARTICLE });
    await sessioning.stopSession({ session });

    const visit = sessioning.recordVisit({ session, url: MUSEUM, sourceUrl: ARTICLE });
    await expect(visit).rejects.toThrow(SessionNotActive);
    await expect(visit).rejects.toThrow("This session has stopped.");
    await expect(sessioning.stopSession({ session })).rejects.toThrow(SessionNotActive);
    expect(await sessioning._visited({ session })).toEqual([{ url: ARTICLE }]);
    expect(await sessioning._connections({ session })).toEqual([]);
  });

  test("an unknown session is refused with SESSION_NOT_FOUND and has no rows", async () => {
    const { sessioning } = await setup();
    const missing = "missing" as Session;
    const visit = sessioning.recordVisit({ session: missing, url: ARTICLE });
    await expect(visit).rejects.toThrow(SessionNotFound);
    await expect(visit).rejects.toThrow("There is no such session.");
    await expect(sessioning.stopSession({ session: missing })).rejects.toThrow(SessionNotFound);
    expect(await sessioning._session({ session: missing })).toEqual([]);
    expect(await sessioning._visited({ session: missing })).toEqual([]);
    expect(await sessioning._connections({ session: missing })).toEqual([]);
  });

  test("the same link followed twice at once records one connection", async () => {
    const { sessioning } = await setup();
    const { session } = await sessioning.startSession({ user: dylan });
    await Promise.all([
      sessioning.recordVisit({ session, url: MUSEUM, sourceUrl: ARTICLE }),
      sessioning.recordVisit({ session, url: MUSEUM, sourceUrl: ARTICLE }),
    ]);
    expect(await sessioning._connections({ session })).toEqual([{ source: ARTICLE, destination: MUSEUM }]);
    expect(await sessioning._visited({ session })).toEqual([{ url: MUSEUM }, { url: ARTICLE }]);
  });

  test("setItem associates one item with a session, and each item with one session", async () => {
    const { sessioning } = await setup();
    const graph = "graph-1" as Graph;
    const { session } = await sessioning.startSession({ user: dylan });
    expect(await sessioning._getItem({ session })).toEqual([]);
    expect(await sessioning._getSessionByItem({ item: graph })).toEqual([]);

    await sessioning.setItem({ session, item: graph });
    expect(await sessioning._getItem({ session })).toEqual([{ item: graph }]);
    expect(await sessioning._getSessionByItem({ item: graph })).toEqual([{ session }]);

    const again = sessioning.setItem({ session, item: "graph-2" as Graph });
    await expect(again).rejects.toThrow(ItemAlreadySet);
    await expect(again).rejects.toThrow("This session already has an associated item.");
    expect(await sessioning._getItem({ session })).toEqual([{ item: graph }]);

    const { session: other } = await sessioning.startSession({ user: dylan });
    const taken = sessioning.setItem({ session: other, item: graph });
    await expect(taken).rejects.toThrow(ItemAlreadyAssociated);
    await expect(taken).rejects.toThrow("This item is already associated with another session.");
    expect(await sessioning._getItem({ session: other })).toEqual([]);

    await expect(sessioning.setItem({ session: "missing" as Session, item: "graph-3" as Graph })).rejects.toThrow(
      SessionNotFound,
    );
  });

  test("of two setItems on one session at once, one wins and the other is refused with ITEM_ALREADY_SET", async () => {
    const { sessioning } = await setup();
    const { session } = await sessioning.startSession({ user: dylan });
    await expectOneWinner(
      [
        sessioning.setItem({ session, item: "graph-1" as Graph }),
        sessioning.setItem({ session, item: "graph-2" as Graph }),
      ],
      ItemAlreadySet,
    );
  });
});
