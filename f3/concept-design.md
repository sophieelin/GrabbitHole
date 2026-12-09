## DiscoveryLinking

**Types**

```text
external User
```

**Purpose**

Preserve connections between sources so that users can understand how discoveries relate to one another and trace the paths between them.

**Principle**

A user discovers a connection between two sources and adds a note explaining their relationship. Another user can then follow this connection to understand how the sources relate and the reasoning behind it.

**State**

```text
a set of Graphs with
  a name String
  a sources set of Sources
  a connections set of Connections

a set of Sources with
  a url String
  a title String
  a notes set of Notes
  a contributors set of Users

a set of Notes with
  a text String
  an author User
  an optional origin Note

a set of Connections with
  a source Source
  a destination Source
  a notes set of Notes
  a contributors set of Users

Rule: Each Source belongs to exactly one Graph.
Rule: Each Connection belongs to exactly one Graph.
Rule: No two Sources within the same Graph have the same URL.
Rule: No two Connections within the same Graph have the same source and destination.
Rule: Both endpoints of a Connection belong to the same Graph as the Connection.
Rule: Each Note belongs to exactly one Source or Connection.
Rule: A note copied by a merge has as its origin the note it was first written as; a note written directly has no origin.
Rule: No Source or Connection has two notes with the same origin, nor a note whose origin is another of its notes.
```

**Actions**

```text
createGraph(name: String): returns (graph: Graph)
  then
    create a new Graph with the given name
      and empty sources and connections
    return graph

addSource(graph: Graph, url: String, contributor: User):
  returns (source: Source)
  where
    graph exists
    no source with the same URL exists in graph
  then
    create a new Source with the given URL, an empty title,
      and contributor included in contributors
    add source to graph
    return source

titleSource(source: Source, title: String)
  where
    source exists
    title is not empty or only whitespace
  then
    set source's title to the given title

addConnection(graph: Graph, source: Source,
  destination: Source, contributor: User):
  returns (connection: Connection)
  where
    graph exists
    source and destination belong to graph
    no connection from source to destination exists in graph
  then
    create a new Connection with the given source and destination
      and contributor included in contributors
    add connection to graph
    return connection

addNoteToSource(source: Source, author: User, text: String):
  returns (note: Note)
  where
    source exists
  then
    create a new Note with the given text and author
    add note to source's notes
    return note

addNoteToConnection(connection: Connection, author: User, text: String):
  returns (note: Note)
  where
    connection exists
  then
    create a new Note with the given text and author
    add note to connection's notes
    return note

removeSource(graph: Graph, source: Source)
  where
    graph exists
    source belongs to graph
  then
    remove source and its associated notes
    remove all connections involving source
      and their associated notes

removeConnection(graph: Graph, connection: Connection)
  where
    graph exists
    connection belongs to graph
  then
    remove connection and its associated notes

removeNote(note: Note)
  where
    note exists
  then
    remove note from its source or connection
    remove note from the set of Notes


editNote(note: Note, text: String)
  where
    note exists
  then
    replace note's text with the given text


mergeGraph(target: Graph, other: Graph)
  where
    target and other exist
    target is not other
  then
    for each Source in other
      reuse a Source in target with the same URL if one exists
      otherwise create a new Source in target

    for each Connection in other
      reuse a Connection in target with the same source
        and destination URLs if one exists
      otherwise create a new Connection in target

    combine notes and contributors from matching
      Sources and Connections, preserving their authors
    copy each note at most once, recording the note it was copied from as its origin
    give each matching Source in target whose title is empty
      the title of its Source in other
```

**Queries**

```text
_graph(graph: Graph): optional (name: String)
  returns the graph's name, if the graph exists

_sources(graph: Graph): many (source: Source, url: String, title: String)
  returns each source in the graph with its URL and title

_sourceByUrl(graph: Graph, url: String): optional (source: Source)
  returns the source with that URL in the graph, if there is one

_source(source: Source): optional (graph: Graph, url: String, title: String)
  returns the source's graph, URL, and title, if the source exists

_connections(graph: Graph): many (connection: Connection, source: Source, destination: Source)
  returns each connection in the graph with its two ends

_connection(connection: Connection): optional (graph: Graph, source: Source, destination: Source)
  returns the connection's graph and two ends, if the connection exists

_note(note: Note): optional (graph: Graph, author: User, text: String)
  returns the note's graph, author, and text, if the note exists

_sourceContributors(source: Source): many (contributor: User)
_connectionContributors(connection: Connection): many (contributor: User)
  return each contributor of the source or connection

_sourceNotes(source: Source): many (note: Note, author: User, text: String)
_connectionNotes(connection: Connection): many (note: Note, author: User, text: String)
  return each note on the source or connection with its author and text
```

**Notes**

- In Grabbithole, Graphs can represent either preliminary research graphs created from individual browsing sessions or main research graphs associated with project spaces. DiscoveryLinking treats both as Graph individuals.
- When merging, the target graph receives sources and connections from the other graph, while the other graph remains unchanged.
- When merging two graphs, notes and contributors from both graphs are preserved, even when matching sources or connections are combined.
- A note's origin keeps a merge from copying the same note twice, so merging a session's graph again after editing it does not duplicate its notes.
- A source's title is the title of its page, and is empty until the source is titled. A URL alone often does not say what a page is: papers in the same catalog differ only by an ID, and a PDF is named by its file. In Grabbithole, the extension titles each page of a session with the title the browser reports, and the session's owner can change a title while reviewing the session. A merge never replaces a title the target graph already has.

---

## Sessioning

**Types**

```text
external User
external Item
external Folder

Status is ACTIVE or STOPPED
```

**Purpose**

Preserve the paths between visited sources so users can understand how they discovered information during a browsing session.

**Principle**

A user starts a browsing session while researching a topic. They open several articles from the same website in different tabs, then follow additional links from those articles. The system records the visited URLs and which pages led to other pages, without duplicating sources or connections. When the session ends, the recorded research paths are saved for later review.

**State**

```text
a set of Sessions with
  a user User
  a status Status
  a name String
  a visited set of String
  an optional item Item
  an optional folder Folder

a set of Connections with
  a session Session
  a source String
  a destination String

Rule: No two Connections have the same session, source, and destination.
Rule: Each Item is associated with at most one Session.
```

**Actions**

```text
startSession(user: User): returns (session: Session)
  then
    create a new Session with
      user set to given user
      status set to ACTIVE
      name set to the empty string
      an empty set of visited URLs
      no associated item and no folder
    return session

setItem(session: Session, item: Item)
  where
    session exists
    session has no associated item
    item is not associated with another Session
  then
    set session's item to given item

recordVisit(session: Session, url: String, sourceUrl?: String)
  where
    session exists
    session's status is ACTIVE
  then
    add url to session's visited URLs if not already present

    if sourceUrl is provided and different from url
      add sourceUrl to session's visited URLs if not already present
      if no Connection with the same session, source, and destination exists
        create a Connection with
          session set to given session
          source set to sourceUrl
          destination set to url

nameSession(session: Session, name: String)
  where
    session exists
    name is not empty or only whitespace
  then
    set session's name to the given name

fileSession(session: Session, folder: Folder)
  where
    session exists
  then
    set session's folder to the given folder,
      replacing any folder it was filed in

stopSession(session: Session)
  where
    session exists
    session's status is ACTIVE
  then
    set session's status to STOPPED
```

**Queries**

```text
_session(session: Session): optional (user: User, status: Status)
  returns the session's user and status, if the session exists

_sessions(user: User): many (session: Session, status: Status, name: String)
  returns each of the user's sessions with its status and name, most recently started first

_sessionsIn(user: User, folder: Folder): many (session: Session, status: Status, name: String)
  returns each of the user's sessions filed in the folder, most recently started first

_getItem(session: Session): optional (item: Item)
  returns the Item associated with the session, if one exists

_getSessionByItem(item: Item): optional (session: Session)
  returns the Session associated with the item, if one exists

_visited(session: Session): many (url: String)
  returns each URL visited in the session once, in the order it was first recorded

_connections(session: Session): many (source: String, destination: String)
  returns every connection recorded in the session, in the order each was first recorded
```

**Notes**

- The browser extension identifies visited URLs and their originating pages when possible, including links opened in new tabs.
- Returning to a previously visited page or switching tabs does not create a new connection unless the user follows a link.
- If the originating page cannot be determined, the URL is recorded without a connection.
- When a session starts, application reactions create a preliminary research graph and associate it with the session using `setItem`. As the user browses, recorded URLs and connections are added to this graph. When the session ends, the graph is available for review and editing before being merged into the main project graph.
- In Grabbithole, `Sessioning.Item` is instantiated as `DiscoveryLinking.Graph`.
- In Grabbithole, `Sessioning.Folder` is instantiated as `Collaborating.Project`. Saving a session in the extension names it and files it in one of the user's projects, where its owner reviews it and proposes it. Only its owner can see it until then.

## Grouping

**Types**

```text
external Item
external Scope
```

**Purpose**

Organize items into named groups so users can see which items belong together.

**Principle**

A user looks over the sources in a research graph and creates a group named after a topic. They put the sources about that topic in the group, and make a second group for another topic. Each source is in at most one group, so putting a source in a different group moves it. Later they rename a group, take a source out, or remove a group, which leaves its sources ungrouped.

**State**

```text
a set of Groups with
  a scope Scope
  a name String

a set of Memberships with
  an item Item
  a group Group

Rule: No two Groups have the same scope and name.
Rule: Each Item has at most one Membership.
```

**Actions**

```text
createGroup(scope: Scope, name: String): returns (group: Group)
  where
    name is not empty
    no group in scope has the same name
  then
    create a new Group with the given scope and name
    return group

renameGroup(group: Group, name: String)
  where
    group exists
    name is not empty
    no other group in the same scope has the same name
  then
    replace group's name with the given name

removeGroup(group: Group)
  where
    group exists
  then
    remove every Membership whose group is group
    remove group

assign(group: Group, item: Item)
  where
    group exists
  then
    remove any Membership of item
    create a Membership of item in group

unassign(item: Item)
  where
    item has a Membership
  then
    remove the Membership of item
```

**Queries**

```text
_group(group: Group): optional (scope: Scope, name: String)
  returns the group's scope and name, if the group exists

_groups(scope: Scope): many (group: Group, name: String)
  returns each group in the scope, in the order they were created

_items(group: Group): many (item: Item)
  returns each item in the group, in the order they were put there

_groupOf(item: Item): optional (group: Group)
  returns the group the item is in, if it is in one
```

**Notes**

- In Grabbithole, `Grouping.Item` is instantiated as `DiscoveryLinking.Source` and `Grouping.Scope` as `DiscoveryLinking.Graph`, so each project's graph has its own set of groups.
- Items can only belong to one group, so `assign` moves an item that is already in another group.
- Removing a group does not delete its items.
- A member can ask an LLM to suggest topic groups for the sources that are in no group yet. Nothing is stored until the member applies a suggestion, which goes through `createGroup` and `assign` like a manual change. Grouping itself knows nothing about the LLM.


## Contributing

**Types**

```text
external User
external Item
external Change

Status is PENDING or ACCEPTED or REJECTED or WITHDRAWN
Seen is TRUE or FALSE
```

**Purpose**

Allow users to propose changes to shared work while preventing unapproved modifications, and preserve the history and review outcomes of contributions.

**Principle**

A project member proposes a change to a shared research graph. An authorized reviewer accepts or rejects the proposal, optionally providing a rejection reason. The proposer can track the proposal's status, view reviewer feedback, and acknowledge the decision. Reviewers can also submit proposals themselves.

**State**

```text
a set of Proposals with
  a proposer User
  a target Item
  a change Change
  a status Status
  an optional reviewer User
  an optional reason String
  a seen Seen
```

**Actions**

```text
propose(user: User, target: Item, change: Change):
  returns (proposal: Proposal)
  then
    create a new Proposal with
      proposer set to user
      target set to target
      change set to change
      status set to PENDING
      seen set to FALSE
    return proposal

accept(proposal: Proposal, reviewer: User)
  where
    proposal exists
    proposal's status is PENDING
  then
    set proposal's status to ACCEPTED
    set reviewer to the given reviewer
    set seen to TRUE if reviewer is the proposer,
      otherwise FALSE

reject(proposal: Proposal, reviewer: User, reason: String)
  where
    proposal exists
    proposal's status is PENDING
  then
    set proposal's status to REJECTED
    set reviewer to the given reviewer
    set reason to the given reason
    set seen to TRUE if reviewer is the proposer,
      otherwise FALSE

withdraw(proposal: Proposal, user: User)
  where
    proposal exists
    proposal's status is PENDING
    user is the proposer
  then
    set proposal's status to WITHDRAWN
    set seen to TRUE

acknowledge(proposal: Proposal, user: User)
  where
    proposal exists
    user is the proposer
    proposal's status is ACCEPTED or REJECTED
  then
    set proposal's seen to TRUE
```

**Queries**

```text
_proposal(proposal: Proposal)
  returns proposal details including status,
    reviewer, reason, and seen

_pending(target: Item)
  returns pending proposals for the target

_proposals(target: Item)
  returns proposal history including status,
    reviewer, reason, and seen
```

**Notes**

- Contributing manages proposals and approval status, not the changes themselves.
- A `Change` represents a proposed operation and its arguments. In Grabbithole, this can be an individual edit to an existing graph or the merging of a preliminary graph into the main project graph.
- Accepted proposals trigger reactions that perform the corresponding DiscoveryLinking actions.

## Collaborating

**Types**

```text
external User
external Item

InvitationStatus is PENDING or ACCEPTED or DECLINED
```

**Purpose**

Allow users to manage participation and permissions within shared projects.

**Principle**

A user creates a shared project and invites others to participate. Once they accept, they become members of the project. The project owner can manage membership and grant certain members permission to review contributions.

**State**

```text
a set of Projects with
  a name String
  an owner User
  a members set of Users
  a reviewers set of Users
  an optional item Item

a set of Invitations with
  a project Project
  an invitee User
  a status InvitationStatus

Rule: Each project's owner belongs to its members and reviewers.
Rule: Each project's reviewers are members of that project.
Rule: Each Item is associated with at most one Project.
```

**Actions**

```text
createProject(owner: User, name: String):
  returns (project: Project)
  then
    create a new Project with
      name set to given name
      owner set to given owner
      owner included in members and reviewers
      no associated item
    return project

setItem(project: Project, item: Item)
  where
    project exists
    project has no associated item
    item is not associated with another Project
  then
    set project's item to given item

invite(project: Project, inviter: User, invitee: User):
  returns (invitation: Invitation)
  where
    project exists
    inviter is the project owner
    invitee is not already a member
    no pending invitation exists for invitee
      in the project
  then
    create a new Invitation with
      project set to given project
      invitee set to given invitee
      status set to PENDING
    return invitation

acceptInvitation(invitation: Invitation, user: User)
  where
    invitation exists
    invitation's status is PENDING
    user is the invitee
  then
    set invitation's status to ACCEPTED
    add user to project's members

declineInvitation(invitation: Invitation, user: User)
  where
    invitation exists
    invitation's status is PENDING
    user is the invitee
  then
    set invitation's status to DECLINED

removeMember(project: Project, owner: User, member: User)
  where
    project exists
    owner is the project owner
    member belongs to project's members
    member is not the owner
  then
    remove member from project's members
    remove member from reviewers if applicable

grantReviewer(project: Project, owner: User, member: User)
  where
    project exists
    owner is the project owner
    member belongs to project's members
    member is not already a reviewer
  then
    add member to project's reviewers

revokeReviewer(project: Project, owner: User, member: User)
  where
    project exists
    owner is the project owner
    member belongs to project's reviewers
    member is not the owner
  then
    remove member from project's reviewers
```

**Queries**

```text
_project(project: Project): optional (name: String, owner: User)
  returns the project's name and owner,
  or no row for an unknown project

_members(project: Project): many (user: User)
  returns each member of the project,
  or no rows for an unknown project

_reviewers(project: Project): many (user: User)
  returns each reviewer of the project,
  or no rows for an unknown project

_invitation(invitation: Invitation): optional (project: Project, invitee: User, status: InvitationStatus)
  returns the invitation's project, invitee, and status,
  or no row for an unknown invitation

_projectsOf(user: User): many (project: Project, name: String)
  returns each project the user belongs to, with its name,
  ordered by name and then by project;
  returns no rows if the user belongs to no projects

_pendingInvitations(user: User): many (invitation: Invitation, project: Project)
  returns all pending invitations for the given user

_canReview(project: Project, user: User): one (allowed: Flag)
  returns true if the project exists and user belongs to its reviewers,
  otherwise false

_canView(project: Project, user: User): one (allowed: Flag)
  returns true if the project exists and user belongs to its members,
  otherwise false

_getItem(project: Project): optional (item: Item)
  returns the item associated with the project,
  or no row if none exists

_getProjectByItem(item: Item): optional (project: Project)
  returns the project associated with the item,
  or no row if none exists
```


**Notes**

- Each project has one owner and may have multiple collaborators.
- Collaborators can propose contributions, but only authorized reviewers can approve them.
- Collaborating manages project membership, permissions, and associations with shared items without managing the items' contents.
- In Grabbithole, `Collaborating.Item` is instantiated as `DiscoveryLinking.Graph`.
- When a project is created, an application reaction creates its main research graph and associates it with the project using `setItem`.

## Some Essential Reactions

### 1. Creating a Project Graph

When a project is created, create its main research graph and associate it with the project. The second step needs the graph the first one returns, so they are chained in one reaction.

```text
reaction createProjectGraph
when
  Collaborating.createProject(owner, name): (project)
then
  DiscoveryLinking.createGraph(name): (graph)
  Collaborating.setItem(project, graph)
```

### 2. Creating a Preliminary Graph

When a research session starts, create an empty preliminary graph and associate it with the session.

```text
reaction createSessionGraph
when
  Sessioning.startSession(user): (session)
then
  DiscoveryLinking.createGraph("Research Session"): (graph)
  Sessioning.setItem(session, graph)
```

### 3. Recording Sources and Connections

When a user visits a URL, add any newly recorded URLs to the session's preliminary graph.

```text
reaction recordSessionSource
when
  Sessioning.recordVisit(session, url, sourceUrl?)
then
  for each newly recorded URL
    DiscoveryLinking.addSource(graph, url, user)
```

When Sessioning records a new connection, add the corresponding connection to the preliminary graph.

```text
reaction recordSessionConnection
when
  Sessioning.recordVisit(session, url, sourceUrl?)
  a new Connection from sourceUrl to url is recorded
then
  DiscoveryLinking.addConnection(
    graph, source, destination, user
  )
```

**Note:** `graph` is the preliminary graph associated with the session (`Sessioning._getItem`), and `user` is the session's researcher. `source` and `destination` are the corresponding `DiscoveryLinking` Sources. Browser navigation that does not represent following a link does not create a connection, and previously recorded sources or connections are not duplicated.

### 4. Accepting a Contribution

Before accepting a contribution, check whether the reviewer is authorized.

```text
reaction authorizeContribution
when
  Requesting.acceptContribution(proposal, reviewer)
then
  if Collaborating._canReview(project, reviewer)
    Contributing.accept(proposal, reviewer)
```

When an authorized reviewer accepts a contribution, apply the proposed change to the main research graph.

```text
reaction acceptGraphContribution
when
  Contributing.accept(proposal, reviewer)
  proposal contains MERGE_GRAPH(target, other)
then
  DiscoveryLinking.mergeGraph(target, other)
```

For individual edits, the corresponding DiscoveryLinking action is performed instead.

```text
reaction acceptNoteEdit
when
  Contributing.accept(proposal, reviewer)
  proposal contains EDIT_NOTE(note, text)
then
  DiscoveryLinking.editNote(note, text)
```

**Note:** These are representative reactions. Other accepted edits invoke their corresponding DiscoveryLinking actions. The application identifies the project associated with the proposal's target graph using `Collaborating._getProjectByItem(target)` before checking reviewer permissions.

### 5. Grouping Sources

Grouping a source does not change the research graph, so it is not a proposal: any member of the project can do it directly. The application checks that the caller is a member of the project the group's graph belongs to, and that the source is in that graph.

```text
reaction assignSourceToGroup
when
  Requesting.assignSource(group, source, user)
then
  if user is a member of the project whose graph is the group's scope
    and source belongs to that graph
    Grouping.assign(group, source)
```

**Note:** When a member asks for suggestions, the application sends the sources that are in no group, and the names of the existing groups, to an LLM. It shows the suggested groups to the member and stores nothing. Applying a suggestion calls `Grouping.createGroup` for each new group and `Grouping.assign` for each source through the same endpoints as a manual change, so existing assignments never change on their own.

### 6. Removing Deleted Sources from Groups

When a source is removed from a graph, take it out of its topic group.

```text
reaction ungroupRemovedSource
when
  DiscoveryLinking.removeSource(graph, source)
  source is in a group
then
  Grouping.unassign(source)
```

**Note:** Removing a source does not delete the group itself.

---

## Concept Roles

### Generic Type Instantiations

1. `DiscoveryLinking.User` → Grabbithole users
2. `Sessioning.User` → Grabbithole users
3. `Sessioning.Item` → `DiscoveryLinking.Graph`
4. `Sessioning.Folder` → `Collaborating.Project`
5. `Grouping.Item` → `DiscoveryLinking.Source`
6. `Grouping.Scope` → `DiscoveryLinking.Graph`
7. `Contributing.User` → Grabbithole users
8. `Contributing.Item` → `DiscoveryLinking.Graph`
9. `Contributing.Change` → Proposed DiscoveryLinking operations and their arguments
10. `Collaborating.User` → Grabbithole users
11. `Collaborating.Item` → `DiscoveryLinking.Graph`

**DiscoveryLinking** manages research graphs, including sources, connections, notes, and contributor attribution. **Sessioning** records visited URLs and the navigation relationships between them, including links opened in different tabs. It works with DiscoveryLinking to create a preliminary graph for each research session. A saved session is filed in one of the researcher's projects through `Sessioning.Folder`. Researchers can review and edit the graph, including its connections and notes, before proposing it to that project's main graph.

**Collaborating** manages project membership, reviewer permissions, and associations with shared items. In Grabbithole, each project is associated with a main research graph through `Collaborating.Item`, instantiated as `DiscoveryLinking.Graph`. Each research session is separately associated with a preliminary graph. **Contributing** allows users to propose changes to a project's main graph. A `Change` represents a DiscoveryLinking operation and its arguments, such as removing sources, adding or removing connections, adding, editing, or removing notes, or merging preliminary graphs. The application collects these arguments when users submit a proposal and preserves them until review. Only authorized reviewers, as determined by Collaborating, can approve or reject contributions. Accepted changes are applied through DiscoveryLinking.

**Grouping** organizes sources in the main research graph into topics. Members create groups and move sources between them directly, without a proposal. A member can also ask an LLM to suggest groups for the sources that are not grouped yet, and nothing changes until they apply a suggestion. Existing assignments remain unchanged unless edited.