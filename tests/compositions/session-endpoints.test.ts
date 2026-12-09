import { describe, expect, test } from "bun:test";
import type { Session } from "../../src/concepts/Sessioning/Sessioning.ts";
import { startGrabbitHole } from "../support/app.ts";
import { ok } from "../support/reusable/results.ts";

const ARTICLE = "https://news.example/roman-concrete";
const MUSEUM = "https://museum.example/pantheon";
const PAPER = "https://journal.example/lime-clasts";

async function setup() {
  const app = await startGrabbitHole();
  const researcher = await app.register("researcher");
  const other = await app.register("other");

  /** Starts a session for the researcher through the endpoint. */
  async function start() {
    return ok(await app.api["/sessions/start"]({ session: researcher.session })).browsingSession as Session;
  }

  /** The session's graph, as visited URLs and "from → to" connections, once the request's work is done. */
  async function graphOf(browsingSession: Session) {
    await app.application.whenIdle();
    const { Sessioning, DiscoveryLinking } = app.application.concepts;
    const [row] = await Sessioning._getItem({ session: browsingSession });
    const graph = row!.item;
    const sources = await DiscoveryLinking._sources({ graph });
    const urlOf = new Map(sources.map(({ source, url }) => [source, url]));
    const connections = await DiscoveryLinking._connections({ graph });
    return {
      urls: sources.map(({ url }) => url),
      connections: connections.map(({ source, destination }) => `${urlOf.get(source)} → ${urlOf.get(destination)}`),
    };
  }

  return { ...app, researcher, other, start, graphOf };
}

describe("Starting a browsing session", () => {
  test("the signed-in user gets a new active session that already has its graph", async () => {
    const { application, api, researcher } = await setup();
    const { Sessioning, DiscoveryLinking } = application.concepts;

    const { browsingSession } = ok(await api["/sessions/start"]({ session: researcher.session }));
    const session = browsingSession as Session;

    expect(await Sessioning._session({ session })).toEqual([{ user: researcher.user, status: "ACTIVE" }]);
    // The endpoint answered only after the graph was associated, so no wait is needed here.
    const [row] = await Sessioning._getItem({ session });
    expect(await DiscoveryLinking._graph({ graph: row!.item })).toEqual([{ name: "Research Session" }]);
  });

  test("each start makes a separate session with its own graph", async () => {
    const { application, api, researcher } = await setup();
    const { Sessioning } = application.concepts;

    const first = ok(await api["/sessions/start"]({ session: researcher.session })).browsingSession as Session;
    const second = ok(await api["/sessions/start"]({ session: researcher.session })).browsingSession as Session;

    expect(first).not.toEqual(second);
    const [a] = await Sessioning._getItem({ session: first });
    const [b] = await Sessioning._getItem({ session: second });
    expect(a!.item).not.toEqual(b!.item);
  });

  test("a caller who is not signed in cannot start one", async () => {
    const { api, researcher } = await setup();
    ok(await api.auth.logout({ session: researcher.session }));

    expect(await api["/sessions/start"]({ session: researcher.session })).toEqual({ error: "NOT_SIGNED_IN" });
  });
});

describe("Recording a visit", () => {
  test("the owner's visits become the session graph's sources and connections", async () => {
    const { api, researcher, start, graphOf } = await setup();
    const browsingSession = await start();
    const visit = async (url: string, sourceUrl: string) =>
      ok(await api["/sessions/visit"]({ session: researcher.session, browsingSession, url, sourceUrl }));

    // The first page has no page before it, so it is sent as its own source.
    await visit(ARTICLE, ARTICLE);
    await visit(MUSEUM, ARTICLE);
    await visit(PAPER, MUSEUM);

    expect(await graphOf(browsingSession)).toEqual({
      urls: [ARTICLE, MUSEUM, PAPER].sort(),
      connections: [`${ARTICLE} → ${MUSEUM}`, `${MUSEUM} → ${PAPER}`],
    });
  });

  test("someone else cannot record into the session, and nothing is added", async () => {
    const { api, other, start, graphOf } = await setup();
    const browsingSession = await start();

    expect(
      await api["/sessions/visit"]({ session: other.session, browsingSession, url: ARTICLE, sourceUrl: ARTICLE }),
    ).toEqual({ error: "FORBIDDEN" });
    expect(await graphOf(browsingSession)).toEqual({ urls: [], connections: [] });
  });

  test("an unknown session is not found, and a stopped session refuses visits", async () => {
    const { application, api, researcher, start } = await setup();
    const browsingSession = await start();

    expect(
      await api["/sessions/visit"]({
        session: researcher.session,
        browsingSession: "no-such-session" as Session,
        url: ARTICLE,
        sourceUrl: ARTICLE,
      }),
    ).toEqual({ error: "SESSION_NOT_FOUND" });

    ok(await application.concepts.Sessioning.stopSession({ session: browsingSession }));
    expect(
      await api["/sessions/visit"]({ session: researcher.session, browsingSession, url: ARTICLE, sourceUrl: ARTICLE }),
    ).toMatchObject({ error: "SESSION_NOT_ACTIVE" });
  });

  test("a caller who is not signed in cannot record a visit", async () => {
    const { api, researcher, start } = await setup();
    const browsingSession = await start();
    ok(await api.auth.logout({ session: researcher.session }));

    expect(
      await api["/sessions/visit"]({ session: researcher.session, browsingSession, url: ARTICLE, sourceUrl: ARTICLE }),
    ).toEqual({ error: "NOT_SIGNED_IN" });
  });
});

describe("Stopping a browsing session", () => {
  test("the owner stops it, and later visits are refused", async () => {
    const { application, api, researcher, start } = await setup();
    const browsingSession = await start();

    ok(await api["/sessions/stop"]({ session: researcher.session, browsingSession }));

    expect(await application.concepts.Sessioning._session({ session: browsingSession })).toEqual([
      { user: researcher.user, status: "STOPPED" },
    ]);
    expect(
      await api["/sessions/visit"]({ session: researcher.session, browsingSession, url: ARTICLE, sourceUrl: ARTICLE }),
    ).toMatchObject({ error: "SESSION_NOT_ACTIVE" });
  });

  test("stopping it twice is refused", async () => {
    const { api, researcher, start } = await setup();
    const browsingSession = await start();
    ok(await api["/sessions/stop"]({ session: researcher.session, browsingSession }));

    expect(await api["/sessions/stop"]({ session: researcher.session, browsingSession })).toMatchObject({
      error: "SESSION_NOT_ACTIVE",
    });
  });

  test("someone else cannot stop it, and an unknown session is not found", async () => {
    const { application, api, researcher, other, start } = await setup();
    const browsingSession = await start();

    expect(await api["/sessions/stop"]({ session: other.session, browsingSession })).toEqual({ error: "FORBIDDEN" });
    expect(await application.concepts.Sessioning._session({ session: browsingSession })).toEqual([
      { user: researcher.user, status: "ACTIVE" },
    ]);
    expect(
      await api["/sessions/stop"]({ session: researcher.session, browsingSession: "no-such-session" as Session }),
    ).toEqual({ error: "SESSION_NOT_FOUND" });
  });

  test("a caller who is not signed in cannot stop it", async () => {
    const { api, researcher, start } = await setup();
    const browsingSession = await start();
    ok(await api.auth.logout({ session: researcher.session }));

    expect(await api["/sessions/stop"]({ session: researcher.session, browsingSession })).toEqual({
      error: "NOT_SIGNED_IN",
    });
  });
});

describe("Removing a page from a session", () => {
  test("the owner removes a page, and its connections go with it", async () => {
    const { api, researcher, start, graphOf } = await setup();
    const browsingSession = await start();
    const visit = async (url: string, sourceUrl: string) =>
      ok(await api["/sessions/visit"]({ session: researcher.session, browsingSession, url, sourceUrl }));
    await visit(ARTICLE, ARTICLE);
    await visit(MUSEUM, ARTICLE);
    await visit(PAPER, MUSEUM);
    await graphOf(browsingSession);

    ok(await api["/sessions/remove-page"]({ session: researcher.session, browsingSession, url: MUSEUM }));

    const { urls, connections } = await graphOf(browsingSession);
    // The source reactions run in no particular order, so the remaining sources are compared as a set.
    expect(urls.toSorted()).toEqual([ARTICLE, PAPER].toSorted());
    expect(connections).toEqual([]);
  });

  test("a stopped session's page can still be removed", async () => {
    const { api, researcher, start, graphOf } = await setup();
    const browsingSession = await start();
    ok(await api["/sessions/visit"]({ session: researcher.session, browsingSession, url: ARTICLE, sourceUrl: ARTICLE }));
    ok(await api["/sessions/stop"]({ session: researcher.session, browsingSession }));
    await graphOf(browsingSession);

    ok(await api["/sessions/remove-page"]({ session: researcher.session, browsingSession, url: ARTICLE }));

    expect(await graphOf(browsingSession)).toEqual({ urls: [], connections: [] });
  });

  test("a page not in the graph is not found, and only the owner can remove one", async () => {
    const { api, researcher, other, start, graphOf } = await setup();
    const browsingSession = await start();
    ok(await api["/sessions/visit"]({ session: researcher.session, browsingSession, url: ARTICLE, sourceUrl: ARTICLE }));
    await graphOf(browsingSession);

    expect(await api["/sessions/remove-page"]({ session: researcher.session, browsingSession, url: PAPER })).toEqual({
      error: "PAGE_NOT_FOUND",
    });
    expect(await api["/sessions/remove-page"]({ session: other.session, browsingSession, url: ARTICLE })).toEqual({
      error: "FORBIDDEN",
    });
    expect(
      await api["/sessions/remove-page"]({ session: researcher.session, browsingSession: "missing" as Session, url: ARTICLE }),
    ).toEqual({ error: "SESSION_NOT_FOUND" });
    expect((await graphOf(browsingSession)).urls).toEqual([ARTICLE]);
  });

  test("a caller who is not signed in cannot remove a page", async () => {
    const { api, researcher, start } = await setup();
    const browsingSession = await start();
    ok(await api.auth.logout({ session: researcher.session }));

    expect(await api["/sessions/remove-page"]({ session: researcher.session, browsingSession, url: ARTICLE })).toEqual({
      error: "NOT_SIGNED_IN",
    });
  });
});

describe("Connecting two pages of a session", () => {
  test("the owner connects two pages the browsing did not connect", async () => {
    const { api, researcher, start, graphOf } = await setup();
    const browsingSession = await start();
    for (const url of [ARTICLE, PAPER]) {
      ok(await api["/sessions/visit"]({ session: researcher.session, browsingSession, url, sourceUrl: url }));
    }
    await graphOf(browsingSession);

    ok(await api["/sessions/add-connection"]({ session: researcher.session, browsingSession, sourceUrl: ARTICLE, url: PAPER }));

    expect((await graphOf(browsingSession)).connections).toEqual([`${ARTICLE} → ${PAPER}`]);
    expect(
      await api["/sessions/add-connection"]({ session: researcher.session, browsingSession, sourceUrl: ARTICLE, url: PAPER }),
    ).toEqual({ error: "CONNECTION_EXISTS" });
  });

  test("a page not in the graph is not found, and only the owner can connect pages", async () => {
    const { api, researcher, other, start, graphOf } = await setup();
    const browsingSession = await start();
    ok(await api["/sessions/visit"]({ session: researcher.session, browsingSession, url: ARTICLE, sourceUrl: ARTICLE }));
    await graphOf(browsingSession);
    const connect = (session: typeof researcher.session, sourceUrl: string, url: string) =>
      api["/sessions/add-connection"]({ session, browsingSession, sourceUrl, url });

    expect(await connect(researcher.session, ARTICLE, MUSEUM)).toEqual({ error: "PAGE_NOT_FOUND" });
    expect(await connect(researcher.session, MUSEUM, ARTICLE)).toEqual({ error: "PAGE_NOT_FOUND" });
    expect(await connect(other.session, ARTICLE, ARTICLE)).toEqual({ error: "FORBIDDEN" });
    expect((await graphOf(browsingSession)).connections).toEqual([]);
  });
});

describe("Writing a note on a session's page", () => {
  test("the owner's note is on the page, and comes into the project when the session is merged", async () => {
    const { api, application, researcher, start } = await setup();
    const browsingSession = await start();
    ok(await api["/sessions/visit"]({ session: researcher.session, browsingSession, url: ARTICLE, sourceUrl: ARTICLE }));
    await application.whenIdle();

    ok(await api["/sessions/add-note"]({ session: researcher.session, browsingSession, url: ARTICLE, text: "Come back to this" }));

    const { graph } = ok(await api["/sessions/graph"]({ session: researcher.session, browsingSession }));
    expect(graph.sources.map(({ url, notes }) => ({ url, notes: notes.map(({ text }) => text) }))).toEqual([
      { url: ARTICLE, notes: ["Come back to this"] },
    ]);

    ok(await api["/sessions/stop"]({ session: researcher.session, browsingSession }));
    const { project } = ok(await api["/projects/create"]({ session: researcher.session, name: "Roman concrete" }));
    const { proposal } = ok(await api["/projects/contributions/submit"]({ session: researcher.session, project, other: graph.graph }));
    ok(await api["/projects/contributions/accept"]({ session: researcher.session, proposal }));
    await application.whenIdle();
    const merged = ok(await api["/projects/graph"]({ session: researcher.session, project })).graph;
    expect(merged.sources.flatMap(({ notes }) => notes.map(({ text }) => text))).toEqual(["Come back to this"]);
  });

  test("a page not in the graph is not found, and only the owner can write a note", async () => {
    const { api, application, researcher, other, start } = await setup();
    const browsingSession = await start();
    ok(await api["/sessions/visit"]({ session: researcher.session, browsingSession, url: ARTICLE, sourceUrl: ARTICLE }));
    await application.whenIdle();
    const note = (session: typeof researcher.session, url: string) =>
      api["/sessions/add-note"]({ session, browsingSession, url, text: "A note" });

    expect(await note(researcher.session, PAPER)).toEqual({ error: "PAGE_NOT_FOUND" });
    expect(await note(other.session, ARTICLE)).toEqual({ error: "FORBIDDEN" });
    const { graph } = ok(await api["/sessions/graph"]({ session: researcher.session, browsingSession }));
    expect(graph.sources.flatMap(({ notes }) => notes)).toEqual([]);
  });
});

describe("Titling a session's page", () => {
  test("the owner's title is on the page, can be replaced, and comes into the project when the session is merged", async () => {
    const { api, application, researcher, start } = await setup();
    const browsingSession = await start();
    ok(await api["/sessions/visit"]({ session: researcher.session, browsingSession, url: ARTICLE, sourceUrl: ARTICLE }));
    ok(await api["/sessions/visit"]({ session: researcher.session, browsingSession, url: MUSEUM, sourceUrl: ARTICLE }));
    await application.whenIdle();
    const titles = async () => {
      const { graph } = ok(await api["/sessions/graph"]({ session: researcher.session, browsingSession }));
      return { graph: graph.graph, titles: Object.fromEntries(graph.sources.map(({ url, title }) => [url, title])) };
    };
    expect((await titles()).titles).toEqual({ [ARTICLE]: "", [MUSEUM]: "" });

    expect(await api["/sessions/title"]({ session: researcher.session, browsingSession, url: ARTICLE, title: "1234.pdf" })).toEqual({});
    ok(await api["/sessions/title"]({ session: researcher.session, browsingSession, url: ARTICLE, title: "  Why Roman concrete lasts " }));
    const session = await titles();
    expect(session.titles).toEqual({ [ARTICLE]: "Why Roman concrete lasts", [MUSEUM]: "" });

    ok(await api["/sessions/stop"]({ session: researcher.session, browsingSession }));
    const { project } = ok(await api["/projects/create"]({ session: researcher.session, name: "Roman concrete" }));
    const { proposal } = ok(await api["/projects/contributions/submit"]({ session: researcher.session, project, other: session.graph }));
    ok(await api["/projects/contributions/accept"]({ session: researcher.session, proposal }));
    await application.whenIdle();
    const merged = ok(await api["/projects/graph"]({ session: researcher.session, project })).graph;
    expect(Object.fromEntries(merged.sources.map(({ url, title }) => [url, title]))).toEqual({
      [ARTICLE]: "Why Roman concrete lasts",
      [MUSEUM]: "",
    });
  });

  test("an empty title is refused, a page not in the graph is not found, and only the owner can title a page", async () => {
    const { api, application, researcher, other, start } = await setup();
    const browsingSession = await start();
    ok(await api["/sessions/visit"]({ session: researcher.session, browsingSession, url: ARTICLE, sourceUrl: ARTICLE }));
    await application.whenIdle();
    const title = (session: typeof researcher.session, url: string, text = "A title") =>
      api["/sessions/title"]({ session, browsingSession, url, title: text });

    expect(await title(researcher.session, ARTICLE, "   ")).toEqual({ error: "EMPTY_TITLE" });
    expect(await title(researcher.session, PAPER)).toEqual({ error: "PAGE_NOT_FOUND" });
    expect(await title(other.session, ARTICLE)).toEqual({ error: "FORBIDDEN" });
    expect(await api["/sessions/title"]({ session: researcher.session, browsingSession: "no-such-session" as Session, url: ARTICLE, title: "A title" })).toEqual({
      error: "SESSION_NOT_FOUND",
    });
    const { graph } = ok(await api["/sessions/graph"]({ session: researcher.session, browsingSession }));
    expect(graph.sources.map(({ title }) => title)).toEqual([""]);
  });
});

describe("Writing a note on a session's connection", () => {
  /** Starts a session where the researcher followed a link from the article to the museum. */
  async function linked() {
    const app = await setup();
    const browsingSession = await app.start();
    ok(await app.api["/sessions/visit"]({ session: app.researcher.session, browsingSession, url: ARTICLE, sourceUrl: ARTICLE }));
    ok(await app.api["/sessions/visit"]({ session: app.researcher.session, browsingSession, url: MUSEUM, sourceUrl: ARTICLE }));
    await app.graphOf(browsingSession);
    const { graph } = ok(await app.api["/sessions/graph"]({ session: app.researcher.session, browsingSession }));
    return { ...app, browsingSession, connection: graph.connections[0].connection };
  }

  test("the owner's note is on the connection, and comes into the project when the session is merged", async () => {
    const { api, application, researcher, browsingSession, connection } = await linked();

    ok(
      await api["/sessions/add-connection-note"]({
        session: researcher.session,
        browsingSession,
        connection,
        text: "The museum page cites this article",
      }),
    );

    const { graph } = ok(await api["/sessions/graph"]({ session: researcher.session, browsingSession }));
    expect(graph.connections.map(({ notes }) => notes.map(({ text }) => text))).toEqual([
      ["The museum page cites this article"],
    ]);

    ok(await api["/sessions/stop"]({ session: researcher.session, browsingSession }));
    const { project } = ok(await api["/projects/create"]({ session: researcher.session, name: "Roman concrete" }));
    const { proposal } = ok(await api["/projects/contributions/submit"]({ session: researcher.session, project, other: graph.graph }));
    ok(await api["/projects/contributions/accept"]({ session: researcher.session, proposal }));
    await application.whenIdle();
    const merged = ok(await api["/projects/graph"]({ session: researcher.session, project })).graph;
    expect(merged.connections.flatMap(({ notes }) => notes.map(({ text }) => text))).toEqual([
      "The museum page cites this article",
    ]);
  });

  test("only the owner can write one, and only on their own session's connection", async () => {
    const { api, researcher, other, browsingSession, connection, start } = await linked();
    const elsewhere = await start();
    const note = (session: typeof researcher.session, into: Session) =>
      api["/sessions/add-connection-note"]({ session, browsingSession: into, connection, text: "A note" });

    expect(await note(other.session, browsingSession)).toEqual({ error: "FORBIDDEN" });
    expect(await note(researcher.session, elsewhere)).toEqual({ error: "CONNECTION_NOT_IN_GRAPH" });
    const { graph } = ok(await api["/sessions/graph"]({ session: researcher.session, browsingSession }));
    expect(graph.connections.flatMap(({ notes }) => notes)).toEqual([]);
  });
});

describe("Removing a connection from a session", () => {
  /** Starts a session where the researcher followed a link from the article to the museum. */
  async function linked() {
    const app = await setup();
    const browsingSession = await app.start();
    ok(await app.api["/sessions/visit"]({ session: app.researcher.session, browsingSession, url: ARTICLE, sourceUrl: ARTICLE }));
    ok(await app.api["/sessions/visit"]({ session: app.researcher.session, browsingSession, url: MUSEUM, sourceUrl: ARTICLE }));
    await app.graphOf(browsingSession);
    const { graph } = ok(await app.api["/sessions/graph"]({ session: app.researcher.session, browsingSession }));
    return { ...app, browsingSession, connection: graph.connections[0].connection };
  }

  test("the owner removes a connection, and both pages stay", async () => {
    const { api, researcher, browsingSession, connection, graphOf } = await linked();

    ok(await api["/sessions/remove-connection"]({ session: researcher.session, browsingSession, connection }));

    const { urls, connections } = await graphOf(browsingSession);
    expect(urls.toSorted()).toEqual([ARTICLE, MUSEUM].toSorted());
    expect(connections).toEqual([]);
  });

  test("only the owner can remove one, and only from their own session's graph", async () => {
    const { api, researcher, other, browsingSession, connection, start, graphOf } = await linked();
    const elsewhere = await start();

    expect(await api["/sessions/remove-connection"]({ session: other.session, browsingSession, connection })).toEqual({
      error: "FORBIDDEN",
    });
    expect(
      await api["/sessions/remove-connection"]({ session: researcher.session, browsingSession: elsewhere, connection }),
    ).toEqual({ error: "CONNECTION_NOT_IN_GRAPH" });
    expect((await graphOf(browsingSession)).connections).toEqual([`${ARTICLE} → ${MUSEUM}`]);
  });
});

describe("Saving a session into a project", () => {
  test("the owner files it in a project they are in, which leaves the project's graph as it was", async () => {
    const { application, api, researcher, start } = await setup();
    const browsingSession = await start();
    ok(await api["/sessions/visit"]({ session: researcher.session, browsingSession, url: ARTICLE, sourceUrl: ARTICLE }));
    const { project } = ok(await api["/projects/create"]({ session: researcher.session, name: "Roman Concrete" }));

    ok(await api["/sessions/save-to"]({ session: researcher.session, browsingSession, project }));

    const { Sessioning } = application.concepts;
    expect(await Sessioning._sessionsIn({ user: researcher.user, folder: project })).toEqual([
      { session: browsingSession, status: "ACTIVE", name: "" },
    ]);
    const { graph } = ok(await api["/projects/graph"]({ session: researcher.session, project }));
    expect(graph.sources).toEqual([]);
  });

  test("a project the owner is not in is forbidden, an unknown one is not found, and only the owner can save it", async () => {
    const { api, researcher, other, start } = await setup();
    const browsingSession = await start();
    const { project: theirs } = ok(await api["/projects/create"]({ session: other.session, name: "Theirs" }));
    const { project: mine } = ok(await api["/projects/create"]({ session: researcher.session, name: "Mine" }));

    expect(await api["/sessions/save-to"]({ session: researcher.session, browsingSession, project: theirs })).toEqual({
      error: "FORBIDDEN",
    });
    expect(
      await api["/sessions/save-to"]({ session: researcher.session, browsingSession, project: "missing" as typeof mine }),
    ).toEqual({ error: "PROJECT_NOT_FOUND" });
    expect(await api["/sessions/save-to"]({ session: other.session, browsingSession, project: theirs })).toEqual({
      error: "FORBIDDEN",
    });
  });
});

describe("Listing the sessions saved in a project", () => {
  test("a member sees only their own sessions saved there, newest first", async () => {
    const { application, api, researcher, other, start } = await setup();
    const { project } = ok(await api["/projects/create"]({ session: researcher.session, name: "Roman Concrete" }));
    const { Collaborating } = application.concepts;
    const { invitation } = ok(await Collaborating.invite({ project, inviter: researcher.user, invitee: other.user }));
    ok(await Collaborating.acceptInvitation({ invitation, user: other.user }));
    const first = await start();
    ok(await api["/sessions/save-to"]({ session: researcher.session, browsingSession: first, project }));
    await Bun.sleep(2);
    const second = await start();
    ok(await api["/sessions/save-to"]({ session: researcher.session, browsingSession: second, project }));
    await start(); // Not saved anywhere.
    const { browsingSession: theirs } = ok(await api["/sessions/start"]({ session: other.session }));
    ok(await api["/sessions/save-to"]({ session: other.session, browsingSession: theirs, project }));

    expect(ok(await api["/projects/sessions"]({ session: researcher.session, project }))).toEqual({
      sessions: [
        { browsingSession: second, status: "ACTIVE", name: "" },
        { browsingSession: first, status: "ACTIVE", name: "" },
      ],
    });
  });

  test("someone who is not a member is forbidden, and an unknown project is not found", async () => {
    const { api, researcher, other } = await setup();
    const { project } = ok(await api["/projects/create"]({ session: researcher.session, name: "Roman Concrete" }));

    expect(await api["/projects/sessions"]({ session: other.session, project })).toEqual({ error: "FORBIDDEN" });
    expect(await api["/projects/sessions"]({ session: other.session, project: "missing" as typeof project })).toEqual({
      error: "PROJECT_NOT_FOUND",
    });
  });
});

describe("Naming a session", () => {
  test("the owner names a stopped session, and the list shows the name", async () => {
    const { api, researcher, start } = await setup();
    const browsingSession = await start();
    ok(await api["/sessions/stop"]({ session: researcher.session, browsingSession }));

    ok(await api["/sessions/name"]({ session: researcher.session, browsingSession, name: "Roman concrete" }));

    expect(ok(await api["/sessions/list"]({ session: researcher.session }))).toEqual({
      sessions: [{ browsingSession, status: "STOPPED", name: "Roman concrete" }],
    });
  });

  test("an empty name is refused, someone else cannot name it, and an unknown session is not found", async () => {
    const { api, researcher, other, start } = await setup();
    const browsingSession = await start();

    expect(await api["/sessions/name"]({ session: researcher.session, browsingSession, name: "  " })).toEqual({
      error: "EMPTY_NAME",
    });
    expect(await api["/sessions/name"]({ session: other.session, browsingSession, name: "Mine now" })).toEqual({
      error: "FORBIDDEN",
    });
    expect(
      await api["/sessions/name"]({ session: researcher.session, browsingSession: "missing" as Session, name: "Any" }),
    ).toEqual({ error: "SESSION_NOT_FOUND" });
  });
});

describe("Listing browsing sessions", () => {
  test("the signed-in user sees only their own sessions, newest first, with status", async () => {
    const { api, researcher, other, start } = await setup();
    expect(ok(await api["/sessions/list"]({ session: researcher.session }))).toEqual({ sessions: [] });

    const first = await start();
    ok(await api["/sessions/stop"]({ session: researcher.session, browsingSession: first }));
    await Bun.sleep(2);
    const second = await start();
    ok(await api["/sessions/start"]({ session: other.session }));

    expect(ok(await api["/sessions/list"]({ session: researcher.session }))).toEqual({
      sessions: [
        { browsingSession: second, status: "ACTIVE", name: "" },
        { browsingSession: first, status: "STOPPED", name: "" },
      ],
    });
  });

  test("a caller who is not signed in cannot list sessions", async () => {
    const { api, researcher } = await setup();
    ok(await api.auth.logout({ session: researcher.session }));

    expect(await api["/sessions/list"]({ session: researcher.session })).toEqual({ error: "NOT_SIGNED_IN" });
  });
});

describe("Reading a session's graph", () => {
  test("the owner sees the session's sources and connections, with contributors", async () => {
    const { application, api, researcher, start } = await setup();
    const browsingSession = await start();
    const visit = async (url: string, sourceUrl: string) =>
      ok(await api["/sessions/visit"]({ session: researcher.session, browsingSession, url, sourceUrl }));
    await visit(ARTICLE, ARTICLE);
    await visit(MUSEUM, ARTICLE);
    await application.whenIdle();

    const { graph } = ok(await api["/sessions/graph"]({ session: researcher.session, browsingSession }));
    const contributors = [{ user: researcher.user, username: "researcher" }];
    const article = graph.sources.find(({ url }) => url === ARTICLE)!;
    const museum = graph.sources.find(({ url }) => url === MUSEUM)!;

    expect(graph.name).toBe("Research Session");
    // Sources come ordered by URL.
    expect(graph.sources).toEqual([
      { source: museum.source, url: MUSEUM, title: "", contributors, notes: [] },
      { source: article.source, url: ARTICLE, title: "", contributors, notes: [] },
    ]);
    expect(graph.connections).toEqual([
      {
        connection: graph.connections[0]!.connection,
        source: article.source,
        destination: museum.source,
        contributors,
        notes: [],
      },
    ]);
  });

  test("a new session's graph is empty", async () => {
    const { application, api, researcher, start } = await setup();
    const browsingSession = await start();
    const [row] = await application.concepts.Sessioning._getItem({ session: browsingSession });

    expect(await api["/sessions/graph"]({ session: researcher.session, browsingSession })).toEqual({
      graph: { graph: row!.item, name: "Research Session", sources: [], connections: [] },
    });
  });

  test("someone else cannot read it, and an unknown session is not found", async () => {
    const { api, researcher, other, start } = await setup();
    const browsingSession = await start();

    expect(await api["/sessions/graph"]({ session: other.session, browsingSession })).toEqual({ error: "FORBIDDEN" });
    expect(
      await api["/sessions/graph"]({ session: researcher.session, browsingSession: "no-such-session" as Session }),
    ).toEqual({ error: "SESSION_NOT_FOUND" });
  });

  test("a caller who is not signed in cannot read it", async () => {
    const { api, researcher, start } = await setup();
    const browsingSession = await start();
    ok(await api.auth.logout({ session: researcher.session }));

    expect(await api["/sessions/graph"]({ session: researcher.session, browsingSession })).toEqual({
      error: "NOT_SIGNED_IN",
    });
  });
});

describe("Previewing a proposed session", () => {
  /**
   * A project owned by the researcher, who reviews it, with two other members who are not
   * reviewers. One of them, the proposer, proposes a named session of two connected pages.
   */
  async function proposed() {
    const app = await setup();
    const { api, application, researcher, other } = app;
    const viewer = await app.register("viewer");
    const outsider = await app.register("outsider");
    const { Collaborating } = application.concepts;
    const { project } = ok(await api["/projects/create"]({ session: researcher.session, name: "Roman Concrete" }));
    for (const member of [other, viewer]) {
      const { invitation } = ok(await Collaborating.invite({ project, inviter: researcher.user, invitee: member.user }));
      ok(await Collaborating.acceptInvitation({ invitation, user: member.user }));
    }

    const { browsingSession } = ok(await api["/sessions/start"]({ session: other.session }));
    ok(await api["/sessions/visit"]({ session: other.session, browsingSession, url: ARTICLE, sourceUrl: ARTICLE }));
    ok(await api["/sessions/visit"]({ session: other.session, browsingSession, url: MUSEUM, sourceUrl: ARTICLE }));
    await application.whenIdle();
    ok(await api["/sessions/name"]({ session: other.session, browsingSession, name: "Pantheon dome" }));
    ok(await api["/sessions/stop"]({ session: other.session, browsingSession }));
    const { graph } = ok(await api["/sessions/graph"]({ session: other.session, browsingSession }));
    const { proposal } = ok(await api["/projects/contributions/submit"]({ session: other.session, project, other: graph.graph }));
    return { ...app, viewer, outsider, project, proposal };
  }

  test("a member who is not a reviewer sees the session's pages, links and name, and the project is unchanged", async () => {
    const { api, viewer, researcher, project, proposal } = await proposed();

    const preview = ok(await api["/sessions/proposal-graph"]({ session: viewer.session, proposal }));

    expect(preview.name).toEqual("Pantheon dome");
    expect(preview.graph.sources.map(({ url }) => url).sort()).toEqual([MUSEUM, ARTICLE].sort());
    const urlOf = new Map(preview.graph.sources.map(({ source, url }) => [source, url]));
    expect(preview.graph.connections.map(({ source, destination }) => `${urlOf.get(source)} → ${urlOf.get(destination)}`)).toEqual([
      `${ARTICLE} → ${MUSEUM}`,
    ]);
    const { graph } = ok(await api["/projects/graph"]({ session: researcher.session, project }));
    expect(graph.sources).toEqual([]);
  });

  test("a reviewer and the proposer can preview it too", async () => {
    const { api, researcher, other, proposal } = await proposed();

    for (const caller of [researcher, other]) {
      expect(ok(await api["/sessions/proposal-graph"]({ session: caller.session, proposal })).name).toEqual("Pantheon dome");
    }
  });

  test("someone outside the project is forbidden, and an unknown proposal is not found", async () => {
    const { api, outsider, proposal } = await proposed();

    expect(await api["/sessions/proposal-graph"]({ session: outsider.session, proposal })).toEqual({ error: "FORBIDDEN" });
    expect(
      await api["/sessions/proposal-graph"]({ session: outsider.session, proposal: "missing" as typeof proposal }),
    ).toEqual({ error: "PROPOSAL_NOT_FOUND" });
  });

  test("once it is accepted or rejected, it can no longer be previewed", async () => {
    const accepted = await proposed();
    ok(await accepted.api["/projects/contributions/accept"]({ session: accepted.researcher.session, proposal: accepted.proposal }));
    expect(await accepted.api["/sessions/proposal-graph"]({ session: accepted.viewer.session, proposal: accepted.proposal })).toEqual({
      error: "PROPOSAL_NOT_PENDING",
    });

    const rejected = await proposed();
    ok(
      await rejected.api["/projects/contributions/reject"]({
        session: rejected.researcher.session,
        proposal: rejected.proposal,
        reason: "",
      }),
    );
    expect(await rejected.api["/sessions/proposal-graph"]({ session: rejected.viewer.session, proposal: rejected.proposal })).toEqual({
      error: "PROPOSAL_NOT_PENDING",
    });
  });

  test("a proposal that is not a session cannot be previewed", async () => {
    const { api, application, viewer, other, project } = await proposed();
    const { Collaborating, Contributing } = application.concepts;
    const [row] = await Collaborating._getItem({ project });
    const change = JSON.stringify({ operation: "ADD_SOURCE_NOTE", source: "s", text: "Check the date", author: other.user });
    const { proposal } = ok(await Contributing.propose({ user: other.user, target: row!.item, change }));

    expect(await api["/sessions/proposal-graph"]({ session: viewer.session, proposal })).toEqual({
      error: "NOT_A_SESSION_PROPOSAL",
    });
  });

  test("a caller who is not signed in cannot preview it", async () => {
    const { api, viewer, proposal } = await proposed();
    ok(await api.auth.logout({ session: viewer.session }));

    expect(await api["/sessions/proposal-graph"]({ session: viewer.session, proposal })).toEqual({ error: "NOT_SIGNED_IN" });
  });
});
