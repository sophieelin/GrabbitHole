# Sessioning

Dylan starts a browsing session, and every page he opens and every link he follows during it is copied into a preliminary research graph of its own. He can then review and edit that graph before proposing to merge it into his project's main graph. These reactions are the ones in sections 2 and 3 of the essential reactions in `f3/concept-design.md`.

When a session starts, [a new graph is created for it](reaction:sessioning.recording.CreateSessionGraph) with `DiscoveryLinking.createGraph`, named "Research Session", and associated with the session using `Sessioning.setItem`. Every later reaction finds the session's graph with `Sessioning._getItem`, and the session's researcher with `Sessioning._session`, who is recorded as the contributor.

Each time Sessioning records a visit, [the visited URL is added to the graph](reaction:sessioning.recording.RecordSessionSource) as a source, unless `DiscoveryLinking._sourceByUrl` finds it there already. When the visit came from following a link and Sessioning recorded a connection from the earlier page, [that page is added too](reaction:sessioning.recording.RecordSessionOrigin) if it is new. A visit whose originating page is the page itself creates no connection in Sessioning, so this reaction does not apply to it.

[The connection between the two pages is added](reaction:sessioning.recording.RecordSessionConnection) once both sources are in the graph, unless the graph already has a connection between them. It waits until the rest of the visit's reactions have finished, because the two source reactions run in no particular order. Returning to a page or switching tabs records no new connection in Sessioning, so it adds none to the graph either.

A visit recorded before the session's graph exists is not copied, because `Sessioning._getItem` has no row for it yet. That is why [the endpoint that starts a session](reaction:sessioning.browsing.StartSession) answers only after its graph is associated.

## Browsing-session endpoints

The browser extension records a session through these endpoints. Each identifies the caller with `SignIn.use`, so a caller who is not signed in is refused with `NOT_SIGNED_IN`. The browsing session is passed as `browsingSession`, because `session` is the sign-in cookie.

The extension [starts a session](reaction:sessioning.browsing.StartSession) for the signed-in user with `Sessioning.startSession`. The endpoint waits for the rest of the request's work to finish, so it answers with the new `browsingSession` only after [the session's graph](reaction:sessioning.recording.CreateSessionGraph) is associated, and a visit recorded right after starting is always copied into the graph. If the graph could not be associated, it answers `SESSION_GRAPH_NOT_FOUND` instead.

While a session is active, the extension [records each visit](reaction:sessioning.browsing.RecordVisit) with `Sessioning.recordVisit`, sending the visited `url` and the `sourceUrl` it came from. Only the session's owner, as `Sessioning._session` gives it, can record into a session: anyone else gets `FORBIDDEN`, and an unknown session gets `SESSION_NOT_FOUND`. A visit to a stopped session is refused by Sessioning with `SESSION_NOT_ACTIVE`. Every request names a `sourceUrl`; for a page with no page before it, the extension sends the page itself, which Sessioning records with no connection. The endpoint answers once Sessioning has recorded the visit. [Copying it into the session's graph](reaction:sessioning.recording.RecordSessionConnection) finishes in the same request's work right after, so a graph read sent immediately after the answer may not include it yet.

When the researcher is done, the extension [stops the session](reaction:sessioning.browsing.StopSession) with `Sessioning.stopSession`, and it records no more visits. The same owner check applies: anyone else gets `FORBIDDEN`, and an unknown session gets `SESSION_NOT_FOUND`. Stopping a session that has already stopped is refused by Sessioning with `SESSION_NOT_ACTIVE`.

Before proposing a session, its owner can [remove a page from its graph](reaction:sessioning.browsing.RemovePage), so a personal or irrelevant page never reaches a project. The page is named by its `url`, found with `DiscoveryLinking._sourceByUrl`, and removed with `DiscoveryLinking.removeSource`, which also removes its connections and notes. This works while the session is recording or after it stops. A URL that is not in the session's graph gets `PAGE_NOT_FOUND`. The owner check is the same as for recording: anyone else gets `FORBIDDEN`, and an unknown session gets `SESSION_NOT_FOUND`. A later visit to the page that is recorded adds it to the graph again, as any new page is.

The owner can also [connect two of the session's pages](reaction:sessioning.browsing.AddConnection) by hand, for a link between them that the browsing did not record. Both pages are named by URL, `sourceUrl` and `url`, found with `DiscoveryLinking._sourceByUrl`, and connected with `DiscoveryLinking.addConnection`, credited to the owner. A URL that is not in the session's graph gets `PAGE_NOT_FOUND`, and a connection the graph already has is refused by DiscoveryLinking with `CONNECTION_EXISTS`. The owner check is the same as for recording.

The owner can [remove a connection](reaction:sessioning.browsing.RemoveConnection) from the session's graph with `DiscoveryLinking.removeConnection`, which leaves both of its pages in the graph. The connection is named by its id, as [the session's graph](reaction:sessioning.browsing.GetSessionGraph) gives it, and one that is not in the session's graph is refused by DiscoveryLinking with `CONNECTION_NOT_IN_GRAPH`, so no other graph's connection can be removed here. The owner check is the same as for recording.

The owner can [write a note on one of the session's pages](reaction:sessioning.browsing.AddNote) while reviewing it, before proposing. The page is named by its `url`, found with `DiscoveryLinking._sourceByUrl`, and the note is added with `DiscoveryLinking.addNoteToSource`, credited to the owner. The note belongs to the session's graph, so when the session is proposed and accepted, merging the graph brings the note into the project's graph. A URL that is not in the session's graph gets `PAGE_NOT_FOUND`. The owner check is the same as for recording.

Each page also gets [a title](reaction:sessioning.browsing.TitlePage). A source is recorded by its URL, and many URLs say nothing about the page: papers in the same catalog differ only by an ID, and a PDF is named by its file. So the extension sends the title the browser reports once a page has loaded, and the owner can replace it while reviewing the session. The page is named by its `url`, found with `DiscoveryLinking._sourceByUrl`, and titled with `DiscoveryLinking.titleSource`, which refuses an empty title with `EMPTY_TITLE`. The title belongs to the session's graph, so merging the graph gives it to the project's source, unless that source already has a title. A URL that is not in the session's graph gets `PAGE_NOT_FOUND`. The owner check is the same as for recording.

The owner can also [write a note on one of the session's connections](reaction:sessioning.browsing.AddConnectionNote), saying why one page led to the other. The connection is named by its id, as [the session's graph](reaction:sessioning.browsing.GetSessionGraph) gives it, and the note is added with `DiscoveryLinking.addNoteToConnection`, credited to the owner. A connection that `DiscoveryLinking._connection` does not place in the session's graph gets `CONNECTION_NOT_IN_GRAPH`, so no other graph's connection can get a note here. Like a note on a page, it belongs to the session's graph, so merging the graph brings it into the project's graph. The owner check is the same as for recording.

The owner [saves a session into a project](reaction:sessioning.browsing.SaveToProject) with `Sessioning.fileSession`, so it can be reviewed and proposed from that project later. Saving only files it there; the project's graph does not change until the session is proposed and accepted. The caller must be a member of the project, as `Collaborating._canView` gives it: anyone else gets `FORBIDDEN`, and an unknown project gets `PROJECT_NOT_FOUND`. Saving it again into another project moves it. The owner check on the session is the same as for recording.

The owner [names a session](reaction:sessioning.browsing.NameSession) with `Sessioning.nameSession`, while it records or after it stops, so they can find it again later. Sessioning refuses an empty name with `EMPTY_NAME`. The owner check is the same as for recording: anyone else gets `FORBIDDEN`, and an unknown session gets `SESSION_NOT_FOUND`.

In a project, a member [lists the sessions they saved there](reaction:sessioning.browsing.ListProjectSessions) and gets [each of their own sessions saved in the project, with its status and name](former:the browsing sessions of (user) saved in (project)), most recently started first, from `Sessioning._sessionsIn`. Only the caller's own sessions are listed: another member's saved sessions stay private until they are proposed. Someone who is not a member gets `FORBIDDEN`, and an unknown project gets `PROJECT_NOT_FOUND`.

To return to an earlier session, the signed-in user [lists their sessions](reaction:sessioning.browsing.ListSessions) and gets [each of their own sessions with its status and name](former:the browsing sessions of (user)), most recently started first, from `Sessioning._sessions`. Only the caller's own sessions are listed, so no one sees another user's browsing.

To review a session, its owner [reads the session's graph](reaction:sessioning.browsing.GetSessionGraph), found with `Sessioning._getItem`. It responds with the same [research graph](former:the research graph (graph)) as a project's main graph, so the frontend draws both the same way. The request names a session, never a graph, so a caller can read only a graph that Sessioning associates with a session of their own. Anyone else gets `FORBIDDEN`, and an unknown session gets `SESSION_NOT_FOUND`. A session with no associated graph gets `SESSION_GRAPH_NOT_FOUND`; this happens only if [creating the session's graph](reaction:sessioning.recording.CreateSessionGraph) failed.

Once a session is proposed to a project, any member of that project can [preview it](reaction:sessioning.browsing.PreviewProposedSession) before it is decided, so a reviewer can see what accepting it would add. The request names the proposal. Its change, read from `Contributing._proposal` and decoded with `decodeChange`, names the session's graph, and `Sessioning._getSessionByItem` finds the session it belongs to. It responds with the same [research graph](former:the research graph (graph)) as a project's main graph, and the name the proposer gave the session, from `Sessioning._sessions`. The caller must be a member of the project the proposal targets, as `Collaborating._canView` gives it, found with `Collaborating._getProjectByItem`: anyone else gets `FORBIDDEN`. A proposal that is no longer pending gets `PROPOSAL_NOT_PENDING`, one that is not a session gets `NOT_A_SESSION_PROPOSAL`, and an unknown proposal gets `PROPOSAL_NOT_FOUND`. Previewing changes nothing: only a reviewer can accept or reject the proposal, on the project's contribution endpoints.

```endpoints
sessioning.browsing.StartSession at /sessions/start
sessioning.browsing.RecordVisit at /sessions/visit
sessioning.browsing.StopSession at /sessions/stop
sessioning.browsing.NameSession at /sessions/name
sessioning.browsing.SaveToProject at /sessions/save-to
sessioning.browsing.RemovePage at /sessions/remove-page
sessioning.browsing.AddConnection at /sessions/add-connection
sessioning.browsing.RemoveConnection at /sessions/remove-connection
sessioning.browsing.AddNote at /sessions/add-note
sessioning.browsing.TitlePage at /sessions/title
sessioning.browsing.AddConnectionNote at /sessions/add-connection-note
sessioning.browsing.ListSessions at /sessions/list
sessioning.browsing.ListProjectSessions at /projects/sessions
sessioning.browsing.GetSessionGraph at /sessions/graph
sessioning.browsing.PreviewProposedSession at /sessions/proposal-graph
```
