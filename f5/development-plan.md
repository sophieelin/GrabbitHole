# F5: Updated Development Plan

## 1. Progress Since F4

### Completed

**Node features (April)**

- Added cross-view navigation: double clicking a source, or choosing "Show in path view"/"Show in group view" from a node's right-click menu, switches views with the source highlighted. A dashed outline marks the chosen node.
- Added "Open original website" and "Copy source URL" to the right-click menu, and matching open and copy icons beside the URL in the source panel. 
- Added "Propose removal" to the right-click menu. 
- Added selection mode (the Select button beside the zoom controls) for picking several sources in either view. Its toolbar has Select all, Clear, a Copy URLs icon button (one URL per line), Done, and two dropdowns:
  - **Assign to group**: "Create new group…" or an existing group.
  - **Remove**: "Remove from groups" takes each selected source out of its own group after a confirmation listing each affected group, and deletes nothing. "Propose removal from graph" proposes removing every selected source.
- Added batched removal proposals. Removing several sources makes one `REMOVE_SOURCE` proposal per source through a new endpoint, `/projects/contributions/submit-source-removal-in-batch`, which records a shared batch in each change (`design/compositions/project-contributions.md`). The Contributing concept is unchanged. Reviewers see a batch as one entry with a checkbox per source and apply their choices in one step; each proposal is still accepted or rejected on its own, so only the approved sources are removed.
- Added source search: a search bar at the top left of the graph (hidden in selection mode) that finds sources by name, domain, or any part of the URL. Choosing one with the mouse or the keyboard selects it, opens its notes panel, and centers and pulses it.
- Fixed proposal requests that previously hung when targets were missing, removed, or outside the project's graph, or when proposals were nonexistent or withdrawn.
- Corrected HTTP error handling to return 404 for missing targets or proposals and 409 for already-reviewed proposals or duplicate connections instead of 500 errors.
- Added regression tests covering stale proposals, bulk and single-source removal, HTTP responses, permissions, and valid proposal operations.

**Browsing sessions and the extension** (Sophie)

- Replaced the extension's Stop button with "Save session", which names the session and saves it into one of the user's projects. A refused save is shown instead of being reported as saved.
- Showed page titles instead of URLs in the extension's page list, with the URL revealed on hover and copied on click.
- Noted in the extension when a page is already in one of the user's projects, and who added it.
- Listed each member's own saved sessions on the project page. Each opens in a review popup that draws the session's graph by path. Other members' saved sessions stay private until proposed.
- Let a session's owner edit it before proposing: remove pages and connections, connect two pages by hand, and write notes on pages.
- Moved proposing a session to the website; the extension links to the saved session instead.
- Applied changes straight away in a project whose only member is the proposer, with no review step. This covers sessions, notes, connections and source removals.

**Contribution history, notifications, and clickable connections** (Amber)

- Added a separate Contributions page with **My contributions** and **Review contributions**. Members see their own proposals, while reviewers can see all proposals, including pending, accepted, and rejected changes.
- Added contribution history filters, reviewer usernames, and rejection feedback so users can track what happened to their proposals.
- Let authors withdraw their own pending proposals before review. 
- Made connection arrows clickable in both graph views. Clicking an arrow darkens it, keeps its two connected sources visible, and fades unrelated nodes and connections.
- Added a Connection Details panel showing the connected sources, contributors, and notes. Users can navigate to either source and propose adding or removing notes, editing their own notes, or removing the connection.
- Replaced duplicated connection-editing controls in Source Details with a **View connection** button that opens the new panel.
- Added contribution notifications: the Contributions button shows a combined count of unread reviewer decisions and pending review tasks. Reviewers also see their own pending proposals in this count.
- Added **New** indicators, an Unread filter, and **Mark as seen** for accepted or rejected proposals. Acknowledgments persist after refreshing, and self-reviewed proposals do not generate unread notifications.
- Extended the Contributing concept with acknowledgment state and added `/projects/contributions/acknowledge`, with permission checks so only the original author can acknowledge a decision.
- Added backend tests for contribution history, withdrawal, and notification permissions, and verified the notification workflow using separate reviewer and member accounts.

**Topic grouping, graph views, and beta checks** (Dylan)

- Added Claude topic grouping. "Suggest groups" sends the sources that are in no group, and the names of the existing groups, to Claude and shows the suggested groups in a dialog. Nothing is stored until a member applies a suggestion, which goes through the same Grouping endpoints as a manual change. The button is hidden when the server has no `ANTHROPIC_API_KEY`.
- Kept the model call outside the concepts: `src/agents/` builds the prompt and checks the answer, and `src/host/suggest.ts` reads the graph and groups through the ordinary endpoints with the caller's sign-in, so only project members can ask. Tests use a stand-in for the model.
- Split the graph into two views with a switch between them. "By group" keeps each topic group together as its own cluster and draws links to other groups only for the selected source. "By path" lays every source out in the order it was reached and draws every connection, colored by group.
- Before the beta, ran every journey on the built app with two accounts: saving, reviewing and proposing a session, grouping, notes, connections, search, selection, inviting, reviewing, rejecting with feedback, and notifications.
- Fixed the project graph staying empty after a session was proposed in a single-member project. It now reloads however the review is closed.
- Updated the F3 concept design, user journey, and design summary to match the code (Sessioning names and folders, DiscoveryLinking note origins and queries, Grouping, and the grouping reactions), and added test instructions to the README.

### Remaining work

- Let reviewers preview a proposed session as a graph before accepting it. Today a session proposal is one line in the review list.
- Show page titles on sources in the project graph. The extension already shows titles, but the graph still names sources from their URLs.
- Finish the visual design: a logo and color palette of our own, and consistent spacing and wording across the pages added since the alpha.
- Keep each group's color when another group is removed. Colors are assigned by position today, so they shift.
- Run user testing for F6 and fix what it finds.
- Perform final usability testing and fix any remaining interface inconsistencies or bugs across different screen sizes.

## 2. How Our Plans Have Changed

- **Grouping is suggested, not automatic.** F3 planned for an LLM to group sources as soon as they were merged into a project. Now a member asks for suggestions and chooses whether to apply them. A merge never waits on or fails because of the model, existing groups never change on their own, and the app works fully without an API key.
- **Grouping is direct, not proposed.** Putting a source in a group does not change the research graph, so any member can do it without a review.
- **One graph became two views.** A single drawing could not both keep groups together and show the order pages were visited in without lines crossing everywhere, so the graph has a group view and a path view, and a source can be opened in either from the other.
- **Sessions are saved into a project and reviewed on the website.** The F4 plan had the extension propose sessions and listed the review screen under the frontend. The extension now only records and saves; a saved session is filed in a project (Sessioning gained a name and a folder), and it is reviewed, edited, and proposed on the project's page. Sophie built the review screen as part of that work.
- **Single-member projects skip review.** A proposal in a project whose only member is the proposer is applied straight away, since nobody else could review it.
- **Contributing grew.** Proposal history, withdrawal from the website, rejection feedback, and notifications with acknowledgment were added, and several removals can be proposed and reviewed together. The F4 plan had only history and withdrawal.
- **Connections became clickable.** They have their own details panel for notes and removal, which replaced the connection controls that used to sit in the source panel.