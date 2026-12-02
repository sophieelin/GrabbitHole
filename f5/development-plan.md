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

### Remaining work
- Perform final usability testing and fix any remaining interface inconsistencies or bugs across different screen sizes.