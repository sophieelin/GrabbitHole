
import { endpoint, receive, respond } from "@mit-sdg/sync-engine/boundary";
import { compute, no, where } from "@mit-sdg/sync-engine/language";
import { concepts, computations } from "../concepts.ts";
import { textInput } from "./reusable/inputs.ts";

const { SignIn, Collaborating, DiscoveryLinking, Contributing, Sessioning } = concepts;

/**
 * Submit a preliminary graph for review. The graph must be the submitting user's own session
 * graph, from a session that has stopped, so no page recorded after proposing reaches the merge.
 * Another user's session graph, a project's main graph, or any other graph is refused.
 */
const SubmitGraph = endpoint(
  "/projects/contributions/submit",
  ({ session, project, other, user, target, change, proposal, browsingSession }) =>
    receive({ session, project, other })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(
        where(
          Collaborating._canView({ project, user }).is({
            allowed: true,
          }),
          Collaborating._getItem({ project }).is({
            item: target,
          }),
          Sessioning._getSessionByItem({ item: other }).is({ session: browsingSession }),
          Sessioning._session({ session: browsingSession }).is({ user, status: "STOPPED" }),
          no(Collaborating._getProjectByItem({ item: other })),
          DiscoveryLinking._graph({ graph: other }).is({}),
          compute(
            computations.makeMergeGraphChange,
            { other },
            change,
          ),
        )
          .then(
            Contributing.propose({
              user,
              target,
              change,
            }).responds({ proposal }),
          )
          .then(respond({ proposal }))
          .named("allowed"),

        where(
          Collaborating._canView({ project, user }).is({
            allowed: false,
          }),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("denied"),

        where(
          Collaborating._canView({ project, user }).is({ allowed: true }),
          Sessioning._getSessionByItem({ item: other }).is({ session: browsingSession }),
          Sessioning._session({ session: browsingSession }).is({}),
          no(Sessioning._session({ session: browsingSession }).is({ user })),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("notOwnSession"),

        where(
          Collaborating._canView({ project, user }).is({ allowed: true }),
          Sessioning._getSessionByItem({ item: other }).is({ session: browsingSession }),
          Sessioning._session({ session: browsingSession }).is({ user, status: "ACTIVE" }),
        )
          .then(respond({ error: "SESSION_STILL_RECORDING" }))
          .named("stillRecording"),

        where(
          Collaborating._canView({ project, user }).is({ allowed: true }),
          no(Sessioning._getSessionByItem({ item: other })),
        )
          .then(respond({ error: "NOT_A_SESSION_GRAPH" }))
          .named("notSessionGraph"),
      ),
  { validators: { input: textInput } },
);

// Submit a proposed edit to an existing note.
const SubmitNoteEdit = endpoint(
  "/projects/contributions/submit-note-edit",
  ({ session, project, note, text, user, target, change, proposal }) =>
    receive({ session, project, note, text })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(
        where(
          Collaborating._canView({ project, user }).is({
            allowed: true,
          }),
          Collaborating._getItem({ project }).is({
            item: target,
          }),
          DiscoveryLinking._note({ note }).is({
            graph: target,
            author: user,
          }),
          compute(
            computations.makeEditNoteChange,
            { note, text },
            change,
          ),
        )
          .then(
            Contributing.propose({
              user,
              target,
              change,
            }).responds({ proposal }),
          )
          .then(respond({ proposal }))
          .named("allowed"),

        // The note is not in the project's graph. It is refused, so the request always gets an answer.
        where(
          Collaborating._canView({ project, user }).is({ allowed: true }),
          Collaborating._getItem({ project }).is({ item: target }),
          no(DiscoveryLinking._note({ note }).is({ graph: target })),
        )
          .then(respond({ error: "NOTE_NOT_FOUND" }))
          .named("notInGraph"),

        // A project member cannot edit another author's note.
        where(
          Collaborating._canView({ project, user }).is({
            allowed: true,
          }),
          Collaborating._getItem({ project }).is({
            item: target,
          }),
          DiscoveryLinking._note({ note }).is({
            graph: target,
          }),
          no(
            DiscoveryLinking._note({ note }).is({
              graph: target,
              author: user,
            }),
          ),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("notNoteAuthor"),


        where(
          Collaborating._canView({ project, user }).is({
            allowed: false,
          }),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("denied"),
      ),
  { validators: { input: textInput } },
);


const SubmitSourceNote = endpoint(
  "/projects/contributions/submit-source-note",
  ({ session, project, source, text, user, target, change, proposal }) =>
    receive({ session, project, source, text })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(
        where(
          Collaborating._canView({ project, user }).is({
            allowed: true,
          }),
          Collaborating._getItem({ project }).is({
            item: target,
          }),
          DiscoveryLinking._source({ source }).is({
            graph: target,
          }),
          compute(
            computations.makeAddSourceNoteChange,
            { source, text, author: user },
            change,
          ),
        )
          .then(
            Contributing.propose({
              user,
              target,
              change,
            }).responds({ proposal }),
          )
          .then(respond({ proposal }))
          .named("allowed"),

        // The source is not in the project's graph. It is refused, so the request always gets an answer.
        where(
          Collaborating._canView({ project, user }).is({ allowed: true }),
          Collaborating._getItem({ project }).is({ item: target }),
          no(DiscoveryLinking._source({ source }).is({ graph: target })),
        )
          .then(respond({ error: "SOURCE_NOT_IN_GRAPH" }))
          .named("notInGraph"),

        where(
          Collaborating._canView({ project, user }).is({
            allowed: false,
          }),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("denied"),
      ),
  { validators: { input: textInput } },
);


const SubmitSourceRemoval = endpoint(
  "/projects/contributions/submit-source-removal",
  ({ session, project, source, user, target, change, proposal }) =>
    receive({ session, project, source })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(
        where(
          Collaborating._canView({ project, user }).is({
            allowed: true,
          }),
          Collaborating._getItem({ project }).is({
            item: target,
          }),
          DiscoveryLinking._source({ source }).is({
            graph: target,
          }),
          compute(
            computations.makeRemoveSourceChange,
            { source },
            change,
          ),
        )
          .then(
            Contributing.propose({
              user,
              target,
              change,
            }).responds({ proposal }),
          )
          .then(respond({ proposal }))
          .named("allowed"),

        // The source is not in the project's graph. It is refused, so the request always gets an answer.
        where(
          Collaborating._canView({ project, user }).is({ allowed: true }),
          Collaborating._getItem({ project }).is({ item: target }),
          no(DiscoveryLinking._source({ source }).is({ graph: target })),
        )
          .then(respond({ error: "SOURCE_NOT_IN_GRAPH" }))
          .named("notInGraph"),

        where(
          Collaborating._canView({ project, user }).is({
            allowed: false,
          }),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("denied"),
      ),
  { validators: { input: textInput } },
);


/**
 * Propose removing one source as part of a batch: the same checks and the same REMOVE_SOURCE
 * proposal as SubmitSourceRemoval, with the batch recorded in the change. The frontend proposes
 * each selected source with one shared batch, and reviewers decide each removal on its own.
 */
const SubmitBatchedSourceRemoval = endpoint(
  "/projects/contributions/submit-source-removal-in-batch",
  ({ session, project, source, batch, user, target, change, proposal }) =>
    receive({ session, project, source, batch })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(
        where(
          Collaborating._canView({ project, user }).is({
            allowed: true,
          }),
          Collaborating._getItem({ project }).is({
            item: target,
          }),
          DiscoveryLinking._source({ source }).is({
            graph: target,
          }),
          compute(
            computations.makeBatchedRemoveSourceChange,
            { source, batch },
            change,
          ),
        )
          .then(
            Contributing.propose({
              user,
              target,
              change,
            }).responds({ proposal }),
          )
          .then(respond({ proposal }))
          .named("allowed"),

        // The source is not in the project's graph. It is refused, so the request always gets an answer.
        where(
          Collaborating._canView({ project, user }).is({ allowed: true }),
          Collaborating._getItem({ project }).is({ item: target }),
          no(DiscoveryLinking._source({ source }).is({ graph: target })),
        )
          .then(respond({ error: "SOURCE_NOT_IN_GRAPH" }))
          .named("notInGraph"),

        where(
          Collaborating._canView({ project, user }).is({
            allowed: false,
          }),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("denied"),
      ),
  { validators: { input: textInput } },
);

const SubmitConnection = endpoint(
  "/projects/contributions/submit-connection",
  ({
    session, project, source, destination, user,
    target, change, proposal,
  }) =>
    receive({ session, project, source, destination })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(
        where(
          Collaborating._canView({ project, user }).is({
            allowed: true,
          }),
          Collaborating._getItem({ project }).is({
            item: target,
          }),
          DiscoveryLinking._source({ source }).is({
            graph: target,
          }),
          DiscoveryLinking._source({ source: destination }).is({
            graph: target,
          }),
          compute(
            computations.makeAddConnectionChange,
            { source, destination, contributor: user },
            change,
          ),
        )
          .then(
            Contributing.propose({
              user,
              target,
              change,
            }).responds({ proposal }),
          )
          .then(respond({ proposal }))
          .named("allowed"),

        // The source is not in the project's graph. It is refused, so the request always gets an answer.
        where(
          Collaborating._canView({ project, user }).is({ allowed: true }),
          Collaborating._getItem({ project }).is({ item: target }),
          no(DiscoveryLinking._source({ source }).is({ graph: target })),
        )
          .then(respond({ error: "SOURCE_NOT_IN_GRAPH" }))
          .named("sourceNotInGraph"),

        // The source is, but the destination is not in the project's graph. It is refused, so the request always gets an answer.
        where(
          Collaborating._canView({ project, user }).is({ allowed: true }),
          Collaborating._getItem({ project }).is({ item: target }),
          DiscoveryLinking._source({ source }).is({ graph: target }),
          no(DiscoveryLinking._source({ source: destination }).is({ graph: target })),
        )
          .then(respond({ error: "SOURCE_NOT_IN_GRAPH" }))
          .named("destinationNotInGraph"),

        where(
          Collaborating._canView({ project, user }).is({
            allowed: false,
          }),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("denied"),
      ),
  { validators: { input: textInput } },
);


const SubmitConnectionRemoval = endpoint(
  "/projects/contributions/submit-connection-removal",
  ({ session, project, connection, user, target, change, proposal }) =>
    receive({ session, project, connection })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(
        where(
          Collaborating._canView({ project, user }).is({
            allowed: true,
          }),
          Collaborating._getItem({ project }).is({
            item: target,
          }),
          DiscoveryLinking._connection({ connection }).is({
            graph: target,
          }),
          compute(
            computations.makeRemoveConnectionChange,
            { connection },
            change,
          ),
        )
          .then(
            Contributing.propose({
              user,
              target,
              change,
            }).responds({ proposal }),
          )
          .then(respond({ proposal }))
          .named("allowed"),

        // The connection is not in the project's graph. It is refused, so the request always gets an answer.
        where(
          Collaborating._canView({ project, user }).is({ allowed: true }),
          Collaborating._getItem({ project }).is({ item: target }),
          no(DiscoveryLinking._connection({ connection }).is({ graph: target })),
        )
          .then(respond({ error: "CONNECTION_NOT_IN_GRAPH" }))
          .named("notInGraph"),

        where(
          Collaborating._canView({ project, user }).is({
            allowed: false,
          }),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("denied"),
      ),
  { validators: { input: textInput } },
);


const SubmitConnectionNote = endpoint(
  "/projects/contributions/submit-connection-note",
  ({ session, project, connection, text, user, target, change, proposal }) =>
    receive({ session, project, connection, text })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(
        where(
          Collaborating._canView({ project, user }).is({
            allowed: true,
          }),
          Collaborating._getItem({ project }).is({
            item: target,
          }),
          DiscoveryLinking._connection({ connection }).is({
            graph: target,
          }),
          compute(
            computations.makeAddConnectionNoteChange,
            { connection, text, author: user },
            change,
          ),
        )
          .then(
            Contributing.propose({
              user,
              target,
              change,
            }).responds({ proposal }),
          )
          .then(respond({ proposal }))
          .named("allowed"),

        // The connection is not in the project's graph. It is refused, so the request always gets an answer.
        where(
          Collaborating._canView({ project, user }).is({ allowed: true }),
          Collaborating._getItem({ project }).is({ item: target }),
          no(DiscoveryLinking._connection({ connection }).is({ graph: target })),
        )
          .then(respond({ error: "CONNECTION_NOT_IN_GRAPH" }))
          .named("notInGraph"),

        where(
          Collaborating._canView({ project, user }).is({
            allowed: false,
          }),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("denied"),
      ),
  { validators: { input: textInput } },
);


const SubmitNoteRemoval = endpoint(
  "/projects/contributions/submit-note-removal",
  ({ session, project, note, user, target, change, proposal }) =>
    receive({ session, project, note })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(
        where(
          Collaborating._canView({ project, user }).is({
            allowed: true,
          }),
          Collaborating._getItem({ project }).is({
            item: target,
          }),
          DiscoveryLinking._note({ note }).is({
            graph: target,
          }),
          compute(
            computations.makeRemoveNoteChange,
            { note },
            change,
          ),
        )
          .then(
            Contributing.propose({
              user,
              target,
              change,
            }).responds({ proposal }),
          )
          .then(respond({ proposal }))
          .named("allowed"),

        // The note is not in the project's graph. It is refused, so the request always gets an answer.
        where(
          Collaborating._canView({ project, user }).is({ allowed: true }),
          Collaborating._getItem({ project }).is({ item: target }),
          no(DiscoveryLinking._note({ note }).is({ graph: target })),
        )
          .then(respond({ error: "NOTE_NOT_FOUND" }))
          .named("notInGraph"),

        where(
          Collaborating._canView({ project, user }).is({
            allowed: false,
          }),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("denied"),
      ),
  { validators: { input: textInput } },
);



// Accept a pending contribution.
const Accept = endpoint(
  "/projects/contributions/accept",
  ({ session, proposal, user, target, change, project, other, note, text, source, destination, contributor, connection, author }) =>
    receive({ session, proposal })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(
        // Approve MERGE_GRAPH.
        where(
          Contributing._proposal({ proposal }).is({
            target,
            change,
            status: "PENDING",
          }),
          Collaborating._getProjectByItem({
            item: target,
          }).is({ project }),
          Collaborating._canReview({ project, user }).is({
            allowed: true,
          }),
          compute(
            computations.decodeChange,
            { change },
            {
              operation: "MERGE_GRAPH",
              other,
            },
          ),
          DiscoveryLinking._graph({ graph: other }).is({}),
        )
          .then(
            DiscoveryLinking.mergeGraph({
              target,
              other,
            }).responds({}),
          )
          .then(
            Contributing.accept({
              proposal,
              reviewer: user,
            }).responds({}),
          )
          .then(respond({}))
          .named("approved"),

        // Approve EDIT_NOTE.
        where(
          Contributing._proposal({ proposal }).is({
            target,
            change,
            status: "PENDING",
          }),
          Collaborating._getProjectByItem({
            item: target,
          }).is({ project }),
          Collaborating._canReview({ project, user }).is({
            allowed: true,
          }),
          compute(
            computations.decodeChange,
            { change },
            {
              operation: "EDIT_NOTE",
              note,
              text,
            },
          ),
          DiscoveryLinking._note({ note }).is({
            graph: target,
          }),
        )
          .then(
            DiscoveryLinking.editNote({
              note,
              text,
            }).responds({}),
          )
          .then(
            Contributing.accept({
              proposal,
              reviewer: user,
            }).responds({}),
          )
          .then(respond({}))
          .named("approvedNoteEdit"),

        // EDIT_NOTE whose note is no longer in the graph (an earlier proposal took it, say):
        // nothing to apply, so the request is refused and the proposal stays pending for a reviewer to reject.
        where(
          Contributing._proposal({ proposal }).is({ target, change, status: "PENDING" }),
          Collaborating._getProjectByItem({ item: target }).is({ project }),
          Collaborating._canReview({ project, user }).is({ allowed: true }),
          compute(computations.decodeChange, { change }, { operation: "EDIT_NOTE", note }),
          no(DiscoveryLinking._note({ note }).is({ graph: target })),
        )
          .then(respond({ error: "NOTE_NOT_FOUND" }))
          .named("noteEditGone"),

        
        // Approve REMOVE_SOURCE.
        where(
          Contributing._proposal({ proposal }).is({
            target,
            change,
            status: "PENDING",
          }),
          Collaborating._getProjectByItem({
            item: target,
          }).is({ project }),
          Collaborating._canReview({ project, user }).is({
            allowed: true,
          }),
          compute(
            computations.decodeChange,
            { change },
            {
              operation: "REMOVE_SOURCE",
              source,
            },
          ),
          DiscoveryLinking._source({ source }).is({
            graph: target,
          }),
        )
          .then(
            DiscoveryLinking.removeSource({
              graph: target,
              source,
            }).responds({}),
          )
          .then(
            Contributing.accept({
              proposal,
              reviewer: user,
            }).responds({}),
          )
          .then(respond({}))
          .named("approvedSourceRemoval"),

        // REMOVE_SOURCE whose source is no longer in the graph (removed by an earlier proposal,
        // say): there is nothing to remove, so the request is refused and the proposal stays
        // pending for a reviewer to reject.
        where(
          Contributing._proposal({ proposal }).is({
            target,
            change,
            status: "PENDING",
          }),
          Collaborating._getProjectByItem({
            item: target,
          }).is({ project }),
          Collaborating._canReview({ project, user }).is({
            allowed: true,
          }),
          compute(
            computations.decodeChange,
            { change },
            {
              operation: "REMOVE_SOURCE",
              source,
            },
          ),
          no(DiscoveryLinking._source({ source }).is({
            graph: target,
          })),
        )
          .then(respond({ error: "SOURCE_NOT_IN_GRAPH" }))
          .named("sourceRemovalGone"),


        // Approve ADD_CONNECTION.
        where(
          Contributing._proposal({ proposal }).is({
            target,
            change,
            status: "PENDING",
          }),
          Collaborating._getProjectByItem({
            item: target,
          }).is({ project }),
          Collaborating._canReview({ project, user }).is({
            allowed: true,
          }),
          compute(
            computations.decodeChange,
            { change },
            {
              operation: "ADD_CONNECTION",
              source,
              destination,
              contributor,
            },
          ),
          DiscoveryLinking._source({ source }).is({
            graph: target,
          }),
          DiscoveryLinking._source({
            source: destination,
          }).is({
            graph: target,
          }),
        )
          .then(
            DiscoveryLinking.addConnection({
                graph: target,
                source,
                destination,
                contributor,
            }).responds({}),
            )
          .then(
            Contributing.accept({
              proposal,
              reviewer: user,
            }).responds({}),
          )
          .then(respond({}))
          .named("approvedConnection"),

        // ADD_CONNECTION whose source is no longer in the graph (an earlier proposal took it, say):
        // nothing to apply, so the request is refused and the proposal stays pending for a reviewer to reject.
        where(
          Contributing._proposal({ proposal }).is({ target, change, status: "PENDING" }),
          Collaborating._getProjectByItem({ item: target }).is({ project }),
          Collaborating._canReview({ project, user }).is({ allowed: true }),
          compute(computations.decodeChange, { change }, { operation: "ADD_CONNECTION", source, destination }),
          no(DiscoveryLinking._source({ source }).is({ graph: target })),
        )
          .then(respond({ error: "SOURCE_NOT_IN_GRAPH" }))
          .named("connectionSourceGone"),

        // ADD_CONNECTION whose destination is no longer in the graph (an earlier proposal took it, say):
        // nothing to apply, so the request is refused and the proposal stays pending for a reviewer to reject.
        where(
          Contributing._proposal({ proposal }).is({ target, change, status: "PENDING" }),
          Collaborating._getProjectByItem({ item: target }).is({ project }),
          Collaborating._canReview({ project, user }).is({ allowed: true }),
          compute(computations.decodeChange, { change }, { operation: "ADD_CONNECTION", source, destination }),
          DiscoveryLinking._source({ source }).is({ graph: target }),
          no(DiscoveryLinking._source({ source: destination }).is({ graph: target })),
        )
          .then(respond({ error: "SOURCE_NOT_IN_GRAPH" }))
          .named("connectionDestinationGone"),

        
        // Approve REMOVE_CONNECTION.
        where(
          Contributing._proposal({ proposal }).is({
            target,
            change,
            status: "PENDING",
          }),
          Collaborating._getProjectByItem({
            item: target,
          }).is({ project }),
          Collaborating._canReview({ project, user }).is({
            allowed: true,
          }),
          compute(
            computations.decodeChange,
            { change },
            {
              operation: "REMOVE_CONNECTION",
              connection,
            },
          ),
          DiscoveryLinking._connection({ connection }).is({
            graph: target,
          }),
        )
          .then(
            DiscoveryLinking.removeConnection({
              graph: target,
              connection,
            }).responds({}),
          )
          .then(
            Contributing.accept({
              proposal,
              reviewer: user,
            }).responds({}),
          )
          .then(respond({}))
          .named("approvedConnectionRemoval"),

        // REMOVE_CONNECTION whose connection is no longer in the graph (an earlier proposal took it, say):
        // nothing to apply, so the request is refused and the proposal stays pending for a reviewer to reject.
        where(
          Contributing._proposal({ proposal }).is({ target, change, status: "PENDING" }),
          Collaborating._getProjectByItem({ item: target }).is({ project }),
          Collaborating._canReview({ project, user }).is({ allowed: true }),
          compute(computations.decodeChange, { change }, { operation: "REMOVE_CONNECTION", connection }),
          no(DiscoveryLinking._connection({ connection }).is({ graph: target })),
        )
          .then(respond({ error: "CONNECTION_NOT_IN_GRAPH" }))
          .named("connectionRemovalGone"),

        
        // Approve ADD_SOURCE_NOTE.
        where(
          Contributing._proposal({ proposal }).is({
            target,
            change,
            status: "PENDING",
          }),
          Collaborating._getProjectByItem({
            item: target,
          }).is({ project }),
          Collaborating._canReview({ project, user }).is({
            allowed: true,
          }),
          compute(
            computations.decodeChange,
            { change },
            {
              operation: "ADD_SOURCE_NOTE",
              source,
              text,
              author,
            },
          ),
          DiscoveryLinking._source({ source }).is({
            graph: target,
          }),
        )
          .then(
            DiscoveryLinking.addNoteToSource({
              source,
              author,
              text,
            }).responds({}),
          )
          .then(
            Contributing.accept({
              proposal,
              reviewer: user,
            }).responds({}),
          )
          .then(respond({}))
          .named("approvedSourceNote"),

        // ADD_SOURCE_NOTE whose source is no longer in the graph (an earlier proposal took it, say):
        // nothing to apply, so the request is refused and the proposal stays pending for a reviewer to reject.
        where(
          Contributing._proposal({ proposal }).is({ target, change, status: "PENDING" }),
          Collaborating._getProjectByItem({ item: target }).is({ project }),
          Collaborating._canReview({ project, user }).is({ allowed: true }),
          compute(computations.decodeChange, { change }, { operation: "ADD_SOURCE_NOTE", source }),
          no(DiscoveryLinking._source({ source }).is({ graph: target })),
        )
          .then(respond({ error: "SOURCE_NOT_IN_GRAPH" }))
          .named("sourceNoteGone"),

          
        
        // Approve ADD_CONNECTION_NOTE.
        where(
          Contributing._proposal({ proposal }).is({
            target,
            change,
            status: "PENDING",
          }),
          Collaborating._getProjectByItem({
            item: target,
          }).is({ project }),
          Collaborating._canReview({ project, user }).is({
            allowed: true,
          }),
          compute(
            computations.decodeChange,
            { change },
            {
              operation: "ADD_CONNECTION_NOTE",
              connection,
              text,
              author,
            },
          ),
          DiscoveryLinking._connection({ connection }).is({
            graph: target,
          }),
        )
          .then(
            DiscoveryLinking.addNoteToConnection({
              connection,
              author,
              text,
            }).responds({}),
          )
          .then(
            Contributing.accept({
              proposal,
              reviewer: user,
            }).responds({}),
          )
          .then(respond({}))
          .named("approvedConnectionNote"),

        // ADD_CONNECTION_NOTE whose connection is no longer in the graph (an earlier proposal took it, say):
        // nothing to apply, so the request is refused and the proposal stays pending for a reviewer to reject.
        where(
          Contributing._proposal({ proposal }).is({ target, change, status: "PENDING" }),
          Collaborating._getProjectByItem({ item: target }).is({ project }),
          Collaborating._canReview({ project, user }).is({ allowed: true }),
          compute(computations.decodeChange, { change }, { operation: "ADD_CONNECTION_NOTE", connection }),
          no(DiscoveryLinking._connection({ connection }).is({ graph: target })),
        )
          .then(respond({ error: "CONNECTION_NOT_IN_GRAPH" }))
          .named("connectionNoteGone"),


        // Approve REMOVE_NOTE.
        where(
          Contributing._proposal({ proposal }).is({
            target,
            change,
            status: "PENDING",
          }),
          Collaborating._getProjectByItem({
            item: target,
          }).is({ project }),
          Collaborating._canReview({ project, user }).is({
            allowed: true,
          }),
          compute(
            computations.decodeChange,
            { change },
            {
              operation: "REMOVE_NOTE",
              note,
            },
          ),
          DiscoveryLinking._note({ note }).is({
            graph: target,
          }),
        )
          .then(
            DiscoveryLinking.removeNote({
              note,
            }).responds({}),
          )
          .then(
            Contributing.accept({
              proposal,
              reviewer: user,
            }).responds({}),
          )
          .then(respond({}))
          .named("approvedNoteRemoval"),

        // REMOVE_NOTE whose note is no longer in the graph (an earlier proposal took it, say):
        // nothing to apply, so the request is refused and the proposal stays pending for a reviewer to reject.
        where(
          Contributing._proposal({ proposal }).is({ target, change, status: "PENDING" }),
          Collaborating._getProjectByItem({ item: target }).is({ project }),
          Collaborating._canReview({ project, user }).is({ allowed: true }),
          compute(computations.decodeChange, { change }, { operation: "REMOVE_NOTE", note }),
          no(DiscoveryLinking._note({ note }).is({ graph: target })),
        )
          .then(respond({ error: "NOTE_NOT_FOUND" }))
          .named("noteRemovalGone"),


        // Unauthorized reviewer.
        where(
          Contributing._proposal({ proposal }).is({ target }),
          Collaborating._getProjectByItem({
            item: target,
          }).is({ project }),
          Collaborating._canReview({ project, user }).is({
            allowed: false,
          }),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("denied"),

        // Already accepted.
        where(
          Contributing._proposal({ proposal }).is({
            target,
            status: "ACCEPTED",
          }),
          Collaborating._getProjectByItem({
            item: target,
          }).is({ project }),
          Collaborating._canReview({ project, user }).is({
            allowed: true,
          }),
        )
          .then(respond({ error: "PROPOSAL_NOT_PENDING" }))
          .named("alreadyAccepted"),

        // Already rejected.
        where(
          Contributing._proposal({ proposal }).is({
            target,
            status: "REJECTED",
          }),
          Collaborating._getProjectByItem({
            item: target,
          }).is({ project }),
          Collaborating._canReview({ project, user }).is({
            allowed: true,
          }),
        )
          .then(respond({ error: "PROPOSAL_NOT_PENDING" }))
          .named("alreadyRejected"),

        // A withdrawn proposal can no longer be decided.
        where(
          Contributing._proposal({ proposal }).is({ target, status: "WITHDRAWN" }),
          Collaborating._getProjectByItem({ item: target }).is({ project }),
          Collaborating._canReview({ project, user }).is({ allowed: true }),
        )
          .then(respond({ error: "PROPOSAL_NOT_PENDING" }))
          .named("alreadyWithdrawn"),

        // There is no such proposal.
        where(no(Contributing._proposal({ proposal })))
          .then(respond({ error: "PROPOSAL_NOT_FOUND" }))
          .named("unknownProposal"),
      ),
  { validators: { input: textInput } },
);

// Reject a pending contribution.
const Reject = endpoint(
  "/projects/contributions/reject",
  ({ session, proposal, reason, user, target, project }) =>
    receive({ session, proposal, reason })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(
        // Authorized rejection.
        where(
          Contributing._proposal({ proposal }).is({
            target,
            status: "PENDING",
          }),
          Collaborating._getProjectByItem({
            item: target,
          }).is({ project }),
          Collaborating._canReview({ project, user }).is({
            allowed: true,
          }),
        )
          .then(
            Contributing.reject({
              proposal,
              reviewer: user,
              reason,
            }).responds({}),
          )
          .then(respond({}))
          .named("rejected"),

        // Unauthorized reviewer.
        where(
          Contributing._proposal({ proposal }).is({ target }),
          Collaborating._getProjectByItem({
            item: target,
          }).is({ project }),
          Collaborating._canReview({ project, user }).is({
            allowed: false,
          }),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("denied"),

        // Already rejected.
        where(
          Contributing._proposal({ proposal }).is({
            target,
            status: "REJECTED",
          }),
          Collaborating._getProjectByItem({
            item: target,
          }).is({ project }),
          Collaborating._canReview({ project, user }).is({
            allowed: true,
          }),
        )
          .then(respond({ error: "PROPOSAL_NOT_PENDING" }))
          .named("alreadyRejected"),

        // Already accepted.
        where(
          Contributing._proposal({ proposal }).is({
            target,
            status: "ACCEPTED",
          }),
          Collaborating._getProjectByItem({
            item: target,
          }).is({ project }),
          Collaborating._canReview({ project, user }).is({
            allowed: true,
          }),
        )
          .then(respond({ error: "PROPOSAL_NOT_PENDING" }))
          .named("alreadyAccepted"),

        // A withdrawn proposal can no longer be decided.
        where(
          Contributing._proposal({ proposal }).is({ target, status: "WITHDRAWN" }),
          Collaborating._getProjectByItem({ item: target }).is({ project }),
          Collaborating._canReview({ project, user }).is({ allowed: true }),
        )
          .then(respond({ error: "PROPOSAL_NOT_PENDING" }))
          .named("alreadyWithdrawn"),

        // There is no such proposal.
        where(no(Contributing._proposal({ proposal })))
          .then(respond({ error: "PROPOSAL_NOT_FOUND" }))
          .named("unknownProposal"),
      ),
  { validators: { input: textInput } },
);


/**
 * A proposer withdraws their own pending proposal.
 * Withdrawn proposals cannot subsequently be accepted or rejected.
 */
const Withdraw = endpoint(
  "/projects/contributions/withdraw",
  ({ session, proposal, user, target, project }) =>
    receive({ session, proposal })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(
        // Only the original proposer can withdraw a pending proposal.
        where(
          Contributing._proposal({ proposal }).is({
            proposer: user,
            target,
            status: "PENDING",
          }),
          Collaborating._getProjectByItem({ item: target }).is({
            project,
          }),
          Collaborating._canView({ project, user }).is({
            allowed: true,
          }),
        )
          .then(
            Contributing.withdraw({
              proposal,
              user,
            }).responds({}),
          )
          .then(respond({}))
          .named("proposer"),

        // Someone else's pending proposal.
        where(
          Contributing._proposal({ proposal }).is({
            target,
            status: "PENDING",
          }),
          Collaborating._getProjectByItem({ item: target }).is({
            project,
          }),
          Collaborating._canView({ project, user }).is({
            allowed: true,
          }),
          no(
            Contributing._proposal({ proposal }).is({
              proposer: user,
            }),
          ),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("notProposer"),

        // A proposal that has already been decided or withdrawn.
        
        // A proposal that has already been decided or withdrawn.
        where(
          Contributing._proposal({ proposal }).is({
            proposer: user,
            target,
          }),
          no(
            Contributing._proposal({ proposal }).is({
              status: "PENDING",
            }),
          ),
          Collaborating._getProjectByItem({ item: target }).is({
            project,
          }),
          Collaborating._canView({ project, user }).is({
            allowed: true,
          }),
        )
          .then(respond({ error: "PROPOSAL_NOT_PENDING" }))
          .named("notPending"),

        

        // Unknown proposal.
        where(no(Contributing._proposal({ proposal })))
          .then(respond({ error: "PROPOSAL_NOT_FOUND" }))
          .named("unknownProposal"),

        
        // A nonmember cannot withdraw a project's proposal.
        where(
          Contributing._proposal({ proposal }).is({
            target,
          }),
          Collaborating._getProjectByItem({ item: target }).is({
            project,
          }),
          Collaborating._canView({ project, user }).is({
            allowed: false,
          }),
        )
          .then(respond({ error: "FORBIDDEN" }))
          .named("notMember"),


      ),

        
  { validators: { input: textInput } },
);



export const composition = {
  SubmitGraph,
  SubmitNoteEdit,
  SubmitSourceRemoval,
  SubmitBatchedSourceRemoval,
  SubmitConnection,
    SubmitConnectionRemoval,
    SubmitSourceNote,
    SubmitConnectionNote,
    SubmitNoteRemoval,
  Accept,
  Reject,
  Withdraw, 
};