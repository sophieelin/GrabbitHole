# GrabbitHole Final Report

## 1. The Problem

Online research is rarely a linear process. We often begin with a simple question, follow links to unfamiliar topics, and gradually fall down an internet rabbit hole. While this process can lead to valuable discoveries, it can be difficult to keep track of everything we find.

This becomes particularly problematic when multiple people are researching a topic together. Consider a group of students working on a research project. Each student explores different websites and shares useful resources through a group chat or shared document. While these tools make it easy to share resources, they often lose the context behind each discovery. As a result, teammates may duplicate research or struggle to understand why a source was shared.

Existing tools address parts of this problem. Browser histories record visited websites but are primarily designed for individual use. Shared documents and bookmarking tools require users to manually save resources, while mind-mapping tools require additional effort to document relationships between them.

We developed GrabbitHole to make this process easier. It allows users to automatically capture their research, contribute discoveries to shared projects, and organize sources together.

## 2. Design Evolution

### Capturing the research process

Our initial idea was inspired by the experience of falling down an internet rabbit hole. Rather than asking users to manually save every interesting website, we wanted to capture their browsing activity as they explored.

We developed a browser extension that records visited websites and the navigation between them during a research session. This information is represented as a directed graph, where nodes represent sources and edges show how one source led to another.

<p align="center">
  <img src="images/browser-in-action.png" width="75%" alt="GrabbitHole browser extension recording a research session">
</p>

<p align="center">
  <em>Figure 1. The browser extension automatically records sources during a research session.</em>
</p>

However, not every website visited during research is relevant or appropriate to share. We therefore separated individual research sessions from shared project graphs. Users explicitly start and stop recording, remove unwanted sources, and decide when to contribute their research. This gives users control over what they share without requiring them to manually document their browsing activity.

### Designing the collaboration process

We drew inspiration from GitHub when designing how users contribute to shared research. Rather than allowing every modification to immediately affect the project, we introduced a proposal and review system. Users can propose merging research sessions, adding connections or notes, and removing existing information. Authorized reviewers can then accept or reject these changes.

<p align="center">
  <img src="images/contributing.png" width="75%" alt="GrabbitHole contribution review interface">
</p>

<p align="center">
  <em>Figure 2. Collaborators can review proposed changes before they are incorporated into the shared graph.</em>
</p>

We also recognized that requiring approval for every action would make collaboration tedious. We distinguished changes to the underlying research from changes to its organization. For example, users can assign sources to groups without approval, while removing a source requires review. This allows collaborators to organize research freely while maintaining control over more consequential changes.

### Supporting different ways of exploring information

Initially, our graph focused on showing the paths users took while browsing. However, as more sessions are added to a project, related sources may appear in different branches simply because they were discovered independently.

We introduced two complementary graph views to address this:

- **By path:** Shows the connections between sources and how they were discovered.
- **By group:** Organizes sources into categories, regardless of their original browsing paths.

Both views represent the same underlying graph. Users can switch between them depending on whether they want to understand the discovery process or explore a particular topic.

<table>
  <tr>
    <td width="50%">
      <img src="images/path-view.png" width="100%" alt="By path view">
    </td>
    <td width="50%">
      <img src="images/group-view.png" width="100%" alt="By group view">
    </td>
  </tr>
</table>

<p align="center">
  <em>Figure 3. The same research graph organized by browsing path (left) and thematic group (right).</em>
</p>

## 3. User Studies

Our user study examined the research workflow, from recording individual browsing sessions to contributing, connecting, annotating, and organizing sources. During the user study, the participants were asked to research the history of coffee and its effects on health across multiple browsing sessions in an effort to provide realism to each given scenario.

### Automatic tracking was intuitive and useful

The two participants kept the browser extension open while browsing and followed the recorded links as they appeared. Starting new sessions and deleting unwanted sources were straightforward. By the second session, each participant independently removed irrelevant links without being prompted.

During the session debrief, a participant explained that they would normally maintain a Google document and manually paste links into it. They appreciated that GrabbitHole automatically remembered the resources they visited.

However, the extension also captured irrelevant pages, including authentication and reCAPTCHA pages, which the participants had to manually remove. Still, both participants found the removal feature intuitive and easy to use, and one explicitly expressed appreciation for the opportunity to edit while researching, praising the flexibility of in-session editing.

These observations showed that automatic tracking and in-session editing form a valuable pair.

### Graphs were not always easy to navigate

The participants understood the distinction between grouping and linking. They described grouping as a way to separate research into topics, such as the history of coffee and its effects on health, while linking represented the progression from one website to another.

However, identifying individual sources was sometimes difficult. PDFs were particularly problematic because their displayed names sometimes consisted of random numbers and letters. Scientific sources also posed an issue. The extension saved a series of scientific papers under extremely similar names, none of which provided useful semantic information about their content. Both participants had to manually reopen certain links to remember what they contained, as the displayed node names weren’t visually useful.

Although the graph successfully captured research relationships, users needed better tools to locate and organize the information within it. As a response, we implemented page titles for sources. Before, each source was named from its URL, which is why papers from the same site looked the same and PDFs showed up as file names. Now the extension saves each page's title while recording, so a paper shows up under its actual title instead of the site's address. For pages where the title is still not useful, like some PDFs, the user can rename the page when reviewing a session before proposing it. The title is used across the graph, the side panel, and search, and hovering over a source shows the full title if it was cut off.

Furthermore, while both participants found it generally intuitive to submit edits to the graph, including actions such as adding notes, both struggled somewhat with adding manual connections due to the unclear placement of the “Propose connection” button. The “Propose connection” button was previously hidden within the “Select” workflow, which doesn’t necessarily linguistically relate to creating connections.

As a response, we “unhid” the connection functionality from the Select workflow and displayed it more clearly by placing a “Connect to…” button in the additional information panel associated with each node. This introduces a more natural progression: a user adds a connection simply by clicking the node they want a connection to stem from, clicking the “Connect to…” button that is clearly placed in the additional information panel that pops up, and clicking the node they want the connection line to point to.

Finally, participants found it difficult to distinguish sessions once they were merged. There was no way of telling exactly who contributed which part of the research graph. Perhaps memorization would have been sufficient for smaller graphs, but bigger graphs seemed unwieldy and hard to navigate. We responded to these complaints by adding a filter by contributor. Selecting a specific contributor would fade all nodes and connections that were not added by that contributor, thus making it easy to attribute credit and providing a far more structured method of navigating larger graphs.

### Proposed sessions need to contain more context for reviewers

Proposed sessions could not be viewed with further context by reviewers. While users were provided with a visualization of their own sessions before proposing, reviewers were unable to see exactly what was contained within each proposed session that was not their own. Reviewers were only privy to: “Add a recorded browsing session; Proposed by: User x”. One user expressed frustration when placed in the position of a reviewer, as they were unable to observe what they were being asked to accept or reject. Another user accepted the proposal but was forced to rely on the limited one-line preview provided.

In response, we added an interactive preview for each proposed session. Opening a proposal displays the full session graph in a pop-up, alongside details about the proposer. Reviewers can interact with the graph just as they would with the main project graph, inspecting how sources are connected, where each page was discovered, and any associated notes. They can also accept or reject the proposal directly from the preview, without modifying the project graph until it is approved. This allows reviewers to evaluate the actual content and context of a proposed session before deciding whether to incorporate it.

## 4. Final Implementation and Improvements

Our final implementation consists of a browser extension and a collaborative web application. The system is built around five independent concepts:

- **Sessioning:** Records and manages browsing sessions.
- **DiscoveryLinking:** Manages research graphs, sources, connections, notes, and graph merging.
- **Collaborating:** Manages projects, membership, and permissions.
- **Contributing:** Manages proposed changes and their review.
- **Grouping:** Organizes sources into thematic categories.

These concepts interact through explicit compositions. For example, creating a project automatically creates its research graph, and accepting a session contribution merges that session's graph into the project. Identical URLs and connections are deduplicated while preserving notes and contributor information.

During our second iteration, we focused on making the research graph easier to navigate and organize as projects grew in size.

We introduced source search, allowing users to locate sources by name, domain, or URL. Selecting a search result centers and highlights the corresponding source while preserving the surrounding graph.

We also made switching between graph views more seamless. Users can double-click a source to move between its thematic group and browsing path without having to locate it again.

To reduce repetitive interactions, we introduced multi-selection and bulk actions. Users can assign multiple sources to groups, ungroup them, copy their URLs, or propose their removal in a single action. We also added contextual menus and group-level actions to make common tasks more accessible.

<p align="center">
  <img src="images/selection.png" width="75%" alt="Multi-selection and bulk organization in the research graph">
</p>

<p align="center">
  <em>Figure 4. Multi-selection allows users to organize and manage multiple sources simultaneously.</em>
</p>

We also improved the reliability of the contribution system. If a proposed change becomes outdated because another collaborator has already modified the graph, the system now handles the conflict explicitly rather than leaving the request unresolved.

Finally, we redesigned the interface with a neutral background, purple branding, pastel group colors, and consistent typography. Group colors remain visible in both graph views, making thematic relationships easier to recognize even when sources are organized by browsing path. We also designed a logo that combines rabbit ears with branching research paths.

These changes made GrabbitHole more than a visualization of browsing history. Users can now actively navigate, organize, and manage their research within the graph itself.

## 5. Reflection, User-Study Propelled Changes, and Future Directions

A central challenge throughout this project was balancing convenience with user control. While automatic tracking simplifies research, it can capture information users did not intend to share. Contributor attribution also risks being misused to monitor individual productivity.

Our user study highlighted several areas for improvement, of which we responded by implementing more descriptive source titles, contributor-based filtering, a clearer visualization of pending contributions, and a more coherent structuring of the connection adding feature. 

Ultimately, developing GrabbitHole taught us that capturing information is only one part of supporting collaborative research. Equally important is giving users the tools to understand, organize, and build upon each other's discoveries.
