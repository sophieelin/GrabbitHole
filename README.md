# GrabbitHole

GrabbitHole helps researchers record browsing sessions,
visualize sources and connections, organize research into
shared projects, and propose changes for review.

## Try GrabbitHole

**Live application:** https://grabbithole.mit-sdg.dev/

The web application is publicly deployed. The companion
Chrome extension is installed separately.

- [Chrome extension installation](#chrome-extension)
- [Beta Demo](https://youtu.be/aC8U5uitHPo)
- [Alpha Demo](https://youtu.be/6xoLLmk5ZkQ)

## Project Documentation

### Problem framing

- [Domain](f2/domain.md)
- [Bad Situations](f2/bad-situations.md)
- [Evidence](f2/evidence.md)
- [Workarounds and Comparables](f2/workarounds-comparables.md)
- [Solution Sketch](f2/solution-sketch.md)
- [Ethical Analysis](f2/ethical-analysis.md)

### Concept design

- [Concept Design](f3/concept-design.md)
- [User Journey](f3/user-journey.md)
- [Visual Design Study](f3/visual-design-study.md)
- [Design Summary](f3/design-summary.md)
- [Development Plan](f3/development-plan.md)

### Alpha

- [Alpha Development Plan](f4/development-plan.md)
- [Alpha Demo Video](https://youtu.be/6xoLLmk5ZkQ)

### Beta

- [Beta Development Plan](f5/development-plan.md)
- [Beta Demo Video](https://youtu.be/aC8U5uitHPo)

### User Testing

- [User Study Task List](f6/tasks.md)
- [User Study 1 Report](f6/report-1.md)
- [User Study 2 Report](f6/report-2.md)
- [Summary of Lessons](f6/lessons.md)

### Final Report and Reflection

- [Project Report](f7/project-report.md)

## Chrome Extension

GrabbitHole includes a Chrome extension that records browsing sessions and sends the collected research paths to the application.

### Installation

1. Download or clone the GrabbitHole GitHub repository.
2. Open Google Chrome and navigate to `chrome://extensions`.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked**.
5. Select the `extension/` folder from the repository, which contains `manifest.json`.
6. Open GrabbitHole from Chrome's Extensions menu. The extension opens in Chrome's side panel.

### Connect to the Deployed App

1. Open the deployed application at https://grabbithole.mit-sdg.dev/ and sign in or register.
2. Open the GrabbitHole Chrome extension.
3. Open **Server and sign-in** at the bottom of the panel, and in **Server address** enter:

   `https://grabbithole.mit-sdg.dev`

4. Click **Check sign-in**. It should say "Signed in as" with your username.

The extension is now configured to communicate with the deployed GrabbitHole backend.

### Using the Extension

1. Click **Start session** in the extension.
2. Browse websites and follow links as part of your research. The panel lists each page as it is recorded.
3. Click **Save session** when finished. Name the session and choose the project to save it into, or a new project.
4. Click **Open on the website**. The saved session opens inside its project, drawn as a graph. Only you can see it there.
5. Remove pages you don't want to share, add notes, then click **Propose to this project**.

**Note:** In a project with other members, a reviewer accepts the session before it appears in the shared graph. In a project where you are the only member, it is added straight away.

The extension is currently distributed through the repository rather than the Chrome Web Store.

## Technical Documentation

- [Development, testing, and deployment guide](docs/development.md)
- [Concept specifications](design/concepts/)
- [Composition specifications](design/compositions/)
- [Backend source code](src/)
- [Frontend source code](frontend/src/)
- [Automated tests](tests/)
