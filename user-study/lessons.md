# Summary of Lessons

These are the five main flaws we found across our two user studies ([Study 1](report-1.md), [Study 2](report-2.md)), starting with the most severe.

| # | Flaw | Level | Severity |
|---|---|---|---|
| 1 | No clear button on the graph to link two sources | Linguistic | Critical |
| 2 | A proposed change is not seen on the graph until accepted | Conceptual | Major |
| 3 | Some sources cannot be told apart by their labels | Linguistic | Moderate |
| 4 | Cannot distinguish sessions once they are added to a project | Conceptual | Moderate |
| 5 | A reviewer cannot see what a proposed session contains | Conceptual | Moderate |

## 1. No clear button on the graph to link two sources

**What happened.** Both participants wanted to link two pages and could not find where to do it. Participant 1 opened "Suggest groups," backed out, and said she was "not sure how to get connections." She only continued after the facilitator pointed her to the bottom of the screen. Participant 2 found the button in Task 4, but in Task 5 he made a group instead and never made the link.

**Why.** The way to add a connection is behind a button called "Select," and "Propose a connection" only shows up after two sources are picked. "Select" does not point to linking or grouping, so a user looking for "connect" has nothing to look for. Once Participant 1 was shown it, she did it again in Tasks 5 and 10 with no trouble, so the steps are fine and the label is the problem.

**Level: linguistic.** The button exists and works. Its name just does not match what the user is trying to do.

**Severity: critical.** Participant 1 needed a hint to keep going, and Participant 2 gave up on a task. It happened in both studies.

**Possible improvements.**
- Add a "Connect to…" button in a source's panel.
- Rename "Select" to something that says what it is for.
- Let users drag from one source to another to link them.

## 2. A proposed change is not seen on the graph until accepted

**What happened.** After proposing, both participants looked at the graph and saw nothing change. Participant 1 asked "has it been accepted yet?" Participant 2 refreshed the page, and only found his pending session two tasks later from a red badge on the Contributions tab. In Task 10 his new link was still pending, so he could not click it and put his note on a source instead.

**Why.** Pending proposals only show up on the Contributions page, and the graph only shows accepted content. In their own project, changes were added right away, so participants expected the same thing in the group project.

**Level: conceptual.** Participants thought "I added it, so it should be there." The app has an in-between state (proposed but not accepted) that the graph never shows.

**Severity: major.** Nobody needed a hint, but it came up every time someone proposed in the group project, and it kept Participant 2 from finishing Task 10 the way it was asked.

**Possible improvements.**
- Show the user's own pending sources and links on the graph in a different style, like a dotted arrow. Participant 2 suggested this.
- After proposing, show a message saying the change is waiting for review.
- Let users add a note to a link at the same time they propose it.

## 3. Some sources cannot be told apart by their labels

**What happened.** Participant 1's PubMed papers all showed up as "pubmed.ncbi.nlm.nih.gov," and Participant 2's PDFs showed up as numbered file names. Both had to click each source to see which one it was. Verification pages were also recorded as sources.

**Why.** The graph makes each label from the page's URL. This works for sites like Wikipedia, where the URL has the title in it, but not for papers from the same catalog or for PDFs. The extension shows page titles while recording, but they are not saved, so the graph cannot use them.

**Level: linguistic.** The source is there, but the words on it do not tell the user what it is.

**Severity: moderate.** Both participants got around it by clicking through, so it never stopped a task. It did slow down every task where they had to find a page.

**Possible improvements.**
- Save each page's title and show it on the graph.
- Let users rename a source.
- Skip verification pages while recording.

## 4. Cannot distinguish sessions once they are added to a project

**What happened.** Task 5 asked for a link between a page from one session and a page from another. Participant 2 could not tell which pages came from which session, and said this was the hardest part of the study. Participant 1 did it from memory. She also asked for a way to color or filter the graph by teammate.

**Why.** When a session is added to a project, its pages go into the graph with who added them, but not which session they came from. Only Participant 2 had trouble here, and the unclear labels from flaw 3 may have been part of it.

**Level: conceptual.** Participants think of their research in sessions, and the project graph does not have sessions.

**Severity: moderate.** It was part of why Participant 2 did not finish Task 5, but Participant 1 was not affected.

**Possible improvements.**
- Keep track of which session each source came from, and let users filter or highlight by session or by teammate.
- When a session is added, offer to put its pages in a group named after it.

## 5. A reviewer cannot see what a proposed session contains

**What happened.** In Task 11, Participant 1 found the pending session but could not see what was in it or what it would add, and wanted more information before deciding. Participant 2 read the one-line description and accepted it.

**Why.** A proposed session is just one line in the review list ("Add a recorded browsing session") with Accept and Reject next to it. That is enough for a small change like a note, but a session is a whole graph and the line does not show any of its pages.

**Level: conceptual.** The app asks the reviewer to make a decision without showing what they are deciding on.

**Severity: moderate.** Both participants finished the task, and only one of them had an issue with it.

**Possible improvements.**
- Let the reviewer open a proposed session as a graph before deciding.
- Show a preview of the project graph with the new pages marked.

## What we would fix first

Flaw 1, since it is the only one where a participant needed a hint, and the fix is small. Then flaw 3, since it came up in almost every task and we know the cause.

## Limits of these studies

- We only had two participants, so some of these could be one person's habits.
- Some of the confusion came from how we worded the tasks. Task 4 asked for "a reminder on a page," and both participants were unsure what that meant. We did not count this as a flaw in the app.
- In Study 1, the facilitator gave one hint and rephrased two tasks, so those tasks were not done fully independently.
