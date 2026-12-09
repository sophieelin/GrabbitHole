import { endpoint, receive, respond } from "@mit-sdg/sync-engine/boundary";
import { compute, each, former, no, reaction, when, where } from "@mit-sdg/sync-engine/language";
import { computations, concepts } from "../concepts.ts";
import { ResearchGraph } from "./project-graphs.ts";
import { textInput } from "./reusable/inputs.ts";

const { Collaborating, Contributing, Sessioning, DiscoveryLinking, SignIn } = concepts;

/** createSessionGraph and associateSessionGraph: each new session gets its own empty preliminary graph. */
const CreateSessionGraph = reaction(({ session, graph }) =>
  when(Sessioning.startSession({}).responds({ session }))
    .then(DiscoveryLinking.createGraph({ name: "Research Session" }).responds({ graph }))
    .then(Sessioning.setItem({ session, item: graph })),
);

/** recordSessionSource, for the visited URL: add it to the session's graph unless it is already there. */
const RecordSessionSource = reaction(({ session, url, graph, user }) =>
  when(Sessioning.recordVisit({ session, url }).responds({}))
    .where(
      Sessioning._getItem({ session }).is({ item: graph }),
      Sessioning._session({ session }).is({ user }),
      no(DiscoveryLinking._sourceByUrl({ graph, url })),
    )
    .then(DiscoveryLinking.addSource({ graph, url, contributor: user })),
);

/**
 * recordSessionSource, for the page the link was followed from. It applies only when Sessioning
 * recorded a connection from it, so a sourceUrl equal to url is never added twice.
 */
const RecordSessionOrigin = reaction(({ session, url, sourceUrl, graph, user }) =>
  when(Sessioning.recordVisit({ session, url, sourceUrl }).responds({}))
    .where(
      Sessioning._connections({ session }).is({ source: sourceUrl, destination: url }),
      Sessioning._getItem({ session }).is({ item: graph }),
      Sessioning._session({ session }).is({ user }),
      no(DiscoveryLinking._sourceByUrl({ graph, url: sourceUrl })),
    )
    .then(DiscoveryLinking.addSource({ graph, url: sourceUrl, contributor: user })),
);

/**
 * recordSessionConnection: once both sources are in the graph, add the connection Sessioning
 * recorded, unless the graph already has it. It waits for the flow to settle because the two
 * source reactions above run in no particular order.
 */
const RecordSessionConnection = reaction(({ session, url, sourceUrl, graph, user, source, destination }) =>
  when(Sessioning.recordVisit({ session, url, sourceUrl }).responds({}))
    .afterFlowSettles()
    .where(
      Sessioning._connections({ session }).is({ source: sourceUrl, destination: url }),
      Sessioning._getItem({ session }).is({ item: graph }),
      Sessioning._session({ session }).is({ user }),
      DiscoveryLinking._sourceByUrl({ graph, url: sourceUrl }).is({ source }),
      DiscoveryLinking._sourceByUrl({ graph, url }).is({ source: destination }),
      no(DiscoveryLinking._connections({ graph }).is({ source, destination })),
    )
    .then(DiscoveryLinking.addConnection({ graph, source, destination, contributor: user })),
);

/**
 * The signed-in user starts a browsing session. It answers only once the session's graph is
 * associated, so a visit the extension records right after cannot arrive before the graph exists.
 * The browsing session is named `browsingSession` because `session` is the sign-in cookie.
 */
const StartSession = endpoint(
  "/sessions/start",
  ({ session, user, browsingSession }) =>
    receive({ session })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(Sessioning.startSession({ user }).responds({ session: browsingSession }))
      .afterFlowSettles()
      .then(
        where(Sessioning._getItem({ session: browsingSession }).is({}))
          .then(respond({ browsingSession }))
          .named("ready"),

        where(no(Sessioning._getItem({ session: browsingSession })))
          .then(respond({ error: "SESSION_GRAPH_NOT_FOUND" }))
          .named("noGraph"),
      ),
  { validators: { input: textInput } },
);

/**
 * The session's owner records a visit. `sourceUrl` is the page the visit came from; for a page
 * with no page before it, the extension sends the page itself, which Sessioning records with no
 * connection. It answers once Sessioning has recorded the visit; copying it into the session's graph
 * finishes right after.
 */
const RecordVisit = endpoint(
  "/sessions/visit",
  ({ session, user, browsingSession, url, sourceUrl }) =>
    receive({ session, browsingSession, url, sourceUrl })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(
        where(Sessioning._session({ session: browsingSession }).is({ user }))
          .then(Sessioning.recordVisit({ session: browsingSession, url, sourceUrl }).responds({}))
          .then(respond({}))
          .named("owner"),

        where(
          Sessioning._session({ session: browsingSession }).is({}),
          no(Sessioning._session({ session: browsingSession }).is({ user })),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("notOwner"),

        where(no(Sessioning._session({ session: browsingSession })))
          .then(respond({ error: "SESSION_NOT_FOUND" }))
          .named("unknownSession"),
      ),
  { validators: { input: textInput } },
);

/** The session's owner stops it, so it records no more visits. */
const StopSession = endpoint(
  "/sessions/stop",
  ({ session, user, browsingSession }) =>
    receive({ session, browsingSession })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(
        where(Sessioning._session({ session: browsingSession }).is({ user }))
          .then(Sessioning.stopSession({ session: browsingSession }).responds({}))
          .then(respond({}))
          .named("owner"),

        where(
          Sessioning._session({ session: browsingSession }).is({}),
          no(Sessioning._session({ session: browsingSession }).is({ user })),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("notOwner"),

        where(no(Sessioning._session({ session: browsingSession })))
          .then(respond({ error: "SESSION_NOT_FOUND" }))
          .named("unknownSession"),
      ),
  { validators: { input: textInput } },
);

/** A user's own browsing sessions, most recently started first, each with its status. */
const SessionsOf = former("the browsing sessions of (user)", ({ user }, { browsingSession, status, name }) =>
  each(Sessioning._sessions({ user }).is({ session: browsingSession, status, name })).form({
    browsingSession,
    status,
    name,
  }),
);

/**
 * The session's owner saves it into one of their projects, to review and propose there later. It
 * is filed only, not proposed: the project's graph does not change. Filing it again moves it.
 */
const SaveToProject = endpoint(
  "/sessions/save-to",
  ({ session, user, browsingSession, project }) =>
    receive({ session, browsingSession, project })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(
        where(
          Sessioning._session({ session: browsingSession }).is({ user }),
          Collaborating._canView({ project, user }).is({ allowed: true }),
        )
          .then(Sessioning.fileSession({ session: browsingSession, folder: project }).responds({}))
          .then(respond({}))
          .named("ownerAndMember"),

        where(
          Sessioning._session({ session: browsingSession }).is({ user }),
          Collaborating._project({ project }).is({}),
          Collaborating._canView({ project, user }).is({ allowed: false }),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("notMember"),

        where(
          Sessioning._session({ session: browsingSession }).is({ user }),
          no(Collaborating._project({ project })),
        )
          .then(respond({ error: "PROJECT_NOT_FOUND" }))
          .named("unknownProject"),

        where(
          Sessioning._session({ session: browsingSession }).is({}),
          no(Sessioning._session({ session: browsingSession }).is({ user })),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("notOwner"),

        where(no(Sessioning._session({ session: browsingSession })))
          .then(respond({ error: "SESSION_NOT_FOUND" }))
          .named("unknownSession"),
      ),
  { validators: { input: textInput } },
);

/** The session's owner names it, while it records or after it stops, so they can find it again. */
const NameSession = endpoint(
  "/sessions/name",
  ({ session, user, browsingSession, name }) =>
    receive({ session, browsingSession, name })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(
        where(Sessioning._session({ session: browsingSession }).is({ user }))
          .then(Sessioning.nameSession({ session: browsingSession, name }).responds({}))
          .then(respond({}))
          .named("owner"),

        where(
          Sessioning._session({ session: browsingSession }).is({}),
          no(Sessioning._session({ session: browsingSession }).is({ user })),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("notOwner"),

        where(no(Sessioning._session({ session: browsingSession })))
          .then(respond({ error: "SESSION_NOT_FOUND" }))
          .named("unknownSession"),
      ),
  { validators: { input: textInput } },
);

/** A user's own sessions saved in a project, most recently started first, each with its status and name. */
const SessionsIn = former(
  "the browsing sessions of (user) saved in (project)",
  ({ user, project }, { browsingSession, status, name }) =>
    each(Sessioning._sessionsIn({ user, folder: project }).is({ session: browsingSession, status, name })).form({
      browsingSession,
      status,
      name,
    }),
);

/**
 * A member lists the sessions they saved in the project, to review and propose one. Only their own
 * sessions are listed; other members' saved sessions stay private until proposed.
 */
const ListProjectSessions = endpoint(
  "/projects/sessions",
  ({ session, user, project }) =>
    receive({ session, project })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(
        where(Collaborating._canView({ project, user }).is({ allowed: true }))
          .then(respond({ sessions: SessionsIn({ user, project }) }))
          .named("member"),

        where(Collaborating._project({ project }).is({}), Collaborating._canView({ project, user }).is({ allowed: false }))
          .then(respond({ error: "FORBIDDEN" }))
          .named("notMember"),

        where(no(Collaborating._project({ project })))
          .then(respond({ error: "PROJECT_NOT_FOUND" }))
          .named("unknownProject"),
      ),
  { validators: { input: textInput } },
);

/** The signed-in user lists their own browsing sessions, so they can return to one to review it. */
const ListSessions = endpoint(
  "/sessions/list",
  ({ session, user }) =>
    receive({ session })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(respond({ sessions: SessionsOf({ user }) })),
  { validators: { input: textInput } },
);

/**
 * The session's owner removes a page from the session's graph before proposing it, so it never
 * reaches a project. Removing a source also removes its connections and notes. The session may be
 * recording or stopped.
 */
const RemovePage = endpoint(
  "/sessions/remove-page",
  ({ session, user, browsingSession, url, graph, source }) =>
    receive({ session, browsingSession, url })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(
        where(
          Sessioning._session({ session: browsingSession }).is({ user }),
          Sessioning._getItem({ session: browsingSession }).is({ item: graph }),
          DiscoveryLinking._sourceByUrl({ graph, url }).is({ source }),
        )
          .then(DiscoveryLinking.removeSource({ graph, source }).responds({}))
          .then(respond({}))
          .named("owner"),

        where(
          Sessioning._session({ session: browsingSession }).is({ user }),
          Sessioning._getItem({ session: browsingSession }).is({ item: graph }),
          no(DiscoveryLinking._sourceByUrl({ graph, url })),
        )
          .then(respond({ error: "PAGE_NOT_FOUND" }))
          .named("notInGraph"),

        where(
          Sessioning._session({ session: browsingSession }).is({ user }),
          no(Sessioning._getItem({ session: browsingSession })),
        )
          .then(respond({ error: "SESSION_GRAPH_NOT_FOUND" }))
          .named("noGraph"),

        where(
          Sessioning._session({ session: browsingSession }).is({}),
          no(Sessioning._session({ session: browsingSession }).is({ user })),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("notOwner"),

        where(no(Sessioning._session({ session: browsingSession })))
          .then(respond({ error: "SESSION_NOT_FOUND" }))
          .named("unknownSession"),
      ),
  { validators: { input: textInput } },
);

/**
 * The session's owner connects two of the session's pages by hand, for a link between them the
 * browsing did not record. The connection is credited to the owner, like the recorded ones.
 */
const AddConnection = endpoint(
  "/sessions/add-connection",
  ({ session, user, browsingSession, sourceUrl, url, graph, source, destination }) =>
    receive({ session, browsingSession, sourceUrl, url })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(
        where(
          Sessioning._session({ session: browsingSession }).is({ user }),
          Sessioning._getItem({ session: browsingSession }).is({ item: graph }),
          DiscoveryLinking._sourceByUrl({ graph, url: sourceUrl }).is({ source }),
          DiscoveryLinking._sourceByUrl({ graph, url }).is({ source: destination }),
        )
          .then(DiscoveryLinking.addConnection({ graph, source, destination, contributor: user }).responds({}))
          .then(respond({}))
          .named("owner"),

        where(
          Sessioning._session({ session: browsingSession }).is({ user }),
          Sessioning._getItem({ session: browsingSession }).is({ item: graph }),
          no(DiscoveryLinking._sourceByUrl({ graph, url: sourceUrl })),
        )
          .then(respond({ error: "PAGE_NOT_FOUND" }))
          .named("noSourcePage"),

        where(
          Sessioning._session({ session: browsingSession }).is({ user }),
          Sessioning._getItem({ session: browsingSession }).is({ item: graph }),
          DiscoveryLinking._sourceByUrl({ graph, url: sourceUrl }).is({}),
          no(DiscoveryLinking._sourceByUrl({ graph, url })),
        )
          .then(respond({ error: "PAGE_NOT_FOUND" }))
          .named("noDestinationPage"),

        where(
          Sessioning._session({ session: browsingSession }).is({ user }),
          no(Sessioning._getItem({ session: browsingSession })),
        )
          .then(respond({ error: "SESSION_GRAPH_NOT_FOUND" }))
          .named("noGraph"),

        where(
          Sessioning._session({ session: browsingSession }).is({}),
          no(Sessioning._session({ session: browsingSession }).is({ user })),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("notOwner"),

        where(no(Sessioning._session({ session: browsingSession })))
          .then(respond({ error: "SESSION_NOT_FOUND" }))
          .named("unknownSession"),
      ),
  { validators: { input: textInput } },
);

/**
 * The session's owner removes a connection from the session's graph, leaving both pages in it. The
 * connection is named by its id, as the session's graph gives it.
 */
const RemoveConnection = endpoint(
  "/sessions/remove-connection",
  ({ session, user, browsingSession, connection, graph }) =>
    receive({ session, browsingSession, connection })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(
        where(
          Sessioning._session({ session: browsingSession }).is({ user }),
          Sessioning._getItem({ session: browsingSession }).is({ item: graph }),
        )
          .then(DiscoveryLinking.removeConnection({ graph, connection }).responds({}))
          .then(respond({}))
          .named("owner"),

        where(
          Sessioning._session({ session: browsingSession }).is({ user }),
          no(Sessioning._getItem({ session: browsingSession })),
        )
          .then(respond({ error: "SESSION_GRAPH_NOT_FOUND" }))
          .named("noGraph"),

        where(
          Sessioning._session({ session: browsingSession }).is({}),
          no(Sessioning._session({ session: browsingSession }).is({ user })),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("notOwner"),

        where(no(Sessioning._session({ session: browsingSession })))
          .then(respond({ error: "SESSION_NOT_FOUND" }))
          .named("unknownSession"),
      ),
  { validators: { input: textInput } },
);

/**
 * The session's owner writes a note on one of the session's connections while reviewing it, saying
 * why one page led to the other. The connection is named by its id, as the session's graph gives
 * it. The note is the session graph's own, so merging the graph brings it into the project.
 */
const AddConnectionNote = endpoint(
  "/sessions/add-connection-note",
  ({ session, user, browsingSession, connection, text, graph, note }) =>
    receive({ session, browsingSession, connection, text })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(
        where(
          Sessioning._session({ session: browsingSession }).is({ user }),
          Sessioning._getItem({ session: browsingSession }).is({ item: graph }),
          DiscoveryLinking._connection({ connection }).is({ graph }),
        )
          .then(DiscoveryLinking.addNoteToConnection({ connection, author: user, text }).responds({ note }))
          .then(respond({ note }))
          .named("owner"),

        where(
          Sessioning._session({ session: browsingSession }).is({ user }),
          Sessioning._getItem({ session: browsingSession }).is({ item: graph }),
          no(DiscoveryLinking._connection({ connection }).is({ graph })),
        )
          .then(respond({ error: "CONNECTION_NOT_IN_GRAPH" }))
          .named("notInGraph"),

        where(
          Sessioning._session({ session: browsingSession }).is({ user }),
          no(Sessioning._getItem({ session: browsingSession })),
        )
          .then(respond({ error: "SESSION_GRAPH_NOT_FOUND" }))
          .named("noGraph"),

        where(
          Sessioning._session({ session: browsingSession }).is({}),
          no(Sessioning._session({ session: browsingSession }).is({ user })),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("notOwner"),

        where(no(Sessioning._session({ session: browsingSession })))
          .then(respond({ error: "SESSION_NOT_FOUND" }))
          .named("unknownSession"),
      ),
  { validators: { input: textInput } },
);

/**
 * The session's owner reads the session's graph, in the same shape as a project's main graph. The
 * caller names the session, never a graph, so only the owner's own session graph can be read here.
 */
const GetSessionGraph = endpoint(
  "/sessions/graph",
  ({ session, user, browsingSession, graph }) =>
    receive({ session, browsingSession })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(
        where(
          Sessioning._session({ session: browsingSession }).is({ user }),
          Sessioning._getItem({ session: browsingSession }).is({ item: graph }),
        )
          .then(respond({ graph: ResearchGraph({ graph }) }))
          .named("owner"),

        where(
          Sessioning._session({ session: browsingSession }).is({ user }),
          no(Sessioning._getItem({ session: browsingSession })),
        )
          .then(respond({ error: "SESSION_GRAPH_NOT_FOUND" }))
          .named("noGraph"),

        where(
          Sessioning._session({ session: browsingSession }).is({}),
          no(Sessioning._session({ session: browsingSession }).is({ user })),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("notOwner"),

        where(no(Sessioning._session({ session: browsingSession })))
          .then(respond({ error: "SESSION_NOT_FOUND" }))
          .named("unknownSession"),
      ),
  { validators: { input: textInput } },
);

/**
 * The session's owner writes a note on one of the session's pages while reviewing it, before it is
 * proposed. The note is the session graph's own, so merging the graph brings it into the project.
 */
const AddNote = endpoint(
  "/sessions/add-note",
  ({ session, user, browsingSession, url, text, graph, source, note }) =>
    receive({ session, browsingSession, url, text })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(
        where(
          Sessioning._session({ session: browsingSession }).is({ user }),
          Sessioning._getItem({ session: browsingSession }).is({ item: graph }),
          DiscoveryLinking._sourceByUrl({ graph, url }).is({ source }),
        )
          .then(DiscoveryLinking.addNoteToSource({ source, author: user, text }).responds({ note }))
          .then(respond({ note }))
          .named("owner"),

        where(
          Sessioning._session({ session: browsingSession }).is({ user }),
          Sessioning._getItem({ session: browsingSession }).is({ item: graph }),
          no(DiscoveryLinking._sourceByUrl({ graph, url })),
        )
          .then(respond({ error: "PAGE_NOT_FOUND" }))
          .named("notInGraph"),

        where(
          Sessioning._session({ session: browsingSession }).is({ user }),
          no(Sessioning._getItem({ session: browsingSession })),
        )
          .then(respond({ error: "SESSION_GRAPH_NOT_FOUND" }))
          .named("noGraph"),

        where(
          Sessioning._session({ session: browsingSession }).is({}),
          no(Sessioning._session({ session: browsingSession }).is({ user })),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("notOwner"),

        where(no(Sessioning._session({ session: browsingSession })))
          .then(respond({ error: "SESSION_NOT_FOUND" }))
          .named("unknownSession"),
      ),
  { validators: { input: textInput } },
);

/**
 * The session's owner gives one of the session's pages its title. The extension sends the title the
 * browser reports once the page has loaded, and the owner can change it while reviewing the session,
 * for a page whose own title says nothing (a PDF named by its file, say). The title is the session
 * graph's own, so merging the graph brings it into the project.
 */
const TitlePage = endpoint(
  "/sessions/title",
  ({ session, user, browsingSession, url, title, graph, source }) =>
    receive({ session, browsingSession, url, title })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(
        where(
          Sessioning._session({ session: browsingSession }).is({ user }),
          Sessioning._getItem({ session: browsingSession }).is({ item: graph }),
          DiscoveryLinking._sourceByUrl({ graph, url }).is({ source }),
        )
          .then(DiscoveryLinking.titleSource({ source, title }).responds({}))
          .then(respond({}))
          .named("owner"),

        where(
          Sessioning._session({ session: browsingSession }).is({ user }),
          Sessioning._getItem({ session: browsingSession }).is({ item: graph }),
          no(DiscoveryLinking._sourceByUrl({ graph, url })),
        )
          .then(respond({ error: "PAGE_NOT_FOUND" }))
          .named("notInGraph"),

        where(
          Sessioning._session({ session: browsingSession }).is({ user }),
          no(Sessioning._getItem({ session: browsingSession })),
        )
          .then(respond({ error: "SESSION_GRAPH_NOT_FOUND" }))
          .named("noGraph"),

        where(
          Sessioning._session({ session: browsingSession }).is({}),
          no(Sessioning._session({ session: browsingSession }).is({ user })),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("notOwner"),

        where(no(Sessioning._session({ session: browsingSession })))
          .then(respond({ error: "SESSION_NOT_FOUND" }))
          .named("unknownSession"),
      ),
  { validators: { input: textInput } },
);

/**
 * Any member of a project previews a session proposed to it before it is decided: the session's
 * graph, in the same shape as a project's main graph, and the name its proposer gave it. The caller
 * names the proposal, never a graph or a session, so only a session that is pending in a project the
 * caller is in can be read here. Deciding stays with reviewers, on the accept and reject endpoints.
 */
const PreviewProposedSession = endpoint(
  "/sessions/proposal-graph",
  ({ session, user, proposal, proposer, target, change, project, other, browsingSession, name }) =>
    receive({ session, proposal })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(
        where(
          Contributing._proposal({ proposal }).is({ proposer, target, change, status: "PENDING" }),
          Collaborating._getProjectByItem({ item: target }).is({ project }),
          Collaborating._canView({ project, user }).is({ allowed: true }),
          compute(computations.decodeChange, { change }, { operation: "MERGE_GRAPH", other }),
          Sessioning._getSessionByItem({ item: other }).is({ session: browsingSession }),
          Sessioning._sessions({ user: proposer }).is({ session: browsingSession, name }),
        )
          .then(respond({ graph: ResearchGraph({ graph: other }), name }))
          .named("member"),

        where(
          Contributing._proposal({ proposal }).is({ target }),
          Collaborating._getProjectByItem({ item: target }).is({ project }),
          Collaborating._canView({ project, user }).is({ allowed: false }),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("notMember"),

        where(
          Contributing._proposal({ proposal }).is({ target }),
          no(Contributing._proposal({ proposal }).is({ status: "PENDING" })),
          Collaborating._getProjectByItem({ item: target }).is({ project }),
          Collaborating._canView({ project, user }).is({ allowed: true }),
        )
          .then(respond({ error: "PROPOSAL_NOT_PENDING" }))
          .named("decided"),

        where(
          Contributing._proposal({ proposal }).is({ target, change, status: "PENDING" }),
          Collaborating._getProjectByItem({ item: target }).is({ project }),
          Collaborating._canView({ project, user }).is({ allowed: true }),
          compute(computations.decodeChange, { change }, { other: null }),
        )
          .then(respond({ error: "NOT_A_SESSION_PROPOSAL" }))
          .named("notSession"),

        where(no(Contributing._proposal({ proposal })))
          .then(respond({ error: "PROPOSAL_NOT_FOUND" }))
          .named("unknownProposal"),
      ),
  { validators: { input: textInput } },
);

export const composition = {
  recording: { CreateSessionGraph, RecordSessionSource, RecordSessionOrigin, RecordSessionConnection },
  browsing: { StartSession, RecordVisit, StopSession, NameSession, SaveToProject, RemovePage, AddConnection, RemoveConnection, AddNote, TitlePage, AddConnectionNote, ListSessions, ListProjectSessions, GetSessionGraph, PreviewProposedSession },
};
