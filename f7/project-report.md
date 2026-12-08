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

## 3. User Study

Our user study examined the research workflow from recording individual browsing sessions to contributing, connecting, annotating, and organizing sources. In one study session, a participant researched the history of coffee and its effects on health across multiple browsing sessions.

### Automatic tracking was intuitive and useful

The participant kept the browser extension open while browsing and followed the recorded links as they appeared. Starting new sessions and deleting unwanted sources were straightforward. By the second session, the participant independently removed irrelevant links without being prompted.

During the debrief, the participant explained that they would normally maintain a Google document and manually paste links into it. They appreciated that GrabbitHole automatically remembered the resources they visited.

However, the extension also captured irrelevant pages, including authentication and reCAPTCHA pages, which the participant had to manually remove. Newly recorded links were sometimes hidden below the visible portion of the extension's list, making it appear as though recording had stopped.

These observations showed that automatic tracking was valuable, but that clearer recording feedback and better filtering could improve the experience.

### Larger graphs were difficult to navigate

The participant understood the distinction between grouping and linking. They described grouping as a way to separate research into topics, such as the history of coffee and its effects on health, while linking represented the progression from one website to another.

However, identifying individual sources became difficult as the graph grew. PDFs were particularly problematic because their displayed names sometimes consisted of random numbers and letters. The participant had to reopen them to remember what they contained.

The participant also struggled to distinguish sources from different research sessions once they were merged into the same graph. This made it difficult to connect discoveries across sessions.

Although the graph successfully captured research relationships, users needed better tools to locate and organize the information within it.

### The contribution process needed clearer feedback

The participant successfully proposed connections and eventually reviewed and approved contributions. However, the distinction between pending and approved changes was not immediately clear.

The first research session was automatically added when creating a project, while subsequent sessions required approval. The participant did not initially understand this difference and was confused when their second session did not appear in the graph.

Similar confusion occurred when proposing connections and notes. In one instance, the participant added a note to a source instead of its connection after encountering difficulty with the proposal process.

During the debrief, the participant suggested displaying pending connections directly in the graph using dotted lines or a different color. This would make the status of proposed changes visible without requiring users to navigate to the Contributions page.

Some difficulties may also have resulted from ambiguity in our task descriptions, particularly when asking the participant to annotate connections. Nevertheless, the repeated confusion around pending contributions revealed a need for clearer feedback.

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

## 5. Reflection and Future Directions

A central challenge throughout this project was balancing convenience with user control. While automatic tracking simplifies research, it can capture information users did not intend to share. Contributor attribution also risks being misused to monitor individual productivity.

Our user study highlighted several areas for improvement, including more descriptive source titles, session-based filtering, clearer visualization of pending contributions, and better filtering of irrelevant browsing activity.

Ultimately, developing GrabbitHole taught us that capturing information is only one part of supporting collaborative research. Equally important is giving users the tools to understand, organize, and build upon each other's discoveries.