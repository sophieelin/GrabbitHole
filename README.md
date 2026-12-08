# GrabbitHole

# F2

- [Domain](f2/domain.md)
- [Bad Situations](f2/bad-situations.md)
- [Evidence](f2/evidence.md)
- [Workarounds and Comparables](f2/workarounds-comparables.md)
- [Solution Sketch](f2/solution-sketch.md)
- [Ethical Analysis](f2/ethical-analysis.md)

# F3

- [Concept Design](f3/concept-design.md)
- [User Journey](f3/user-journey.md)
- [Visual Design Study](f3/visual-design-study.md)
- [Design Summary](f3/design-summary.md)
- [Development Plan](f3/development-plan.md)

# F4

- [Alpha Development Plan](f4/development-plan.md)

# F5

- [Updated Development Plan](f5/development-plan.md)
- [Beta Demo Video](https://youtu.be/aC8U5uitHPo)

# F6

- [User Study Task List](user-study/tasks.md)
- [User Study 1 Report](user-study/report-1.md)
- [User Study 2 Report](user-study/report-2.md)
- [Summary of Lessons](user-study/lessons.md)

# F7

- [Project Report](f7/project-report.md)

# The app

GrabbitHole is built on [sync-engine](https://github.com/mit-sdg/sync-engine), with a Vue frontend. The code started as a copy of [ConceptBox](https://github.com/mit-sdg/conceptbox), the course's example app (MIT license, in `LICENSE-conceptbox`), cut down to signing in, with our own concepts added on top.

## Live Demo

**Deployed application:** https://grabbithole.mit-sdg.dev/

GrabbitHole allows researchers to record browsing sessions, visualize sources and connections, organize research into shared projects, and propose changes for review.

The web application is publicly deployed. The companion Chrome extension must be installed separately using the instructions below.


### F5 Beta Demo Video

[Watch our F5 Beta Demo on YouTube](https://youtu.be/aC8U5uitHPo)

### F4 Alpha Demo Video

[Watch our F4 Alpha Demo on YouTube](https://youtu.be/6xoLLmk5ZkQ)

## Run it

You need [Bun](https://bun.sh) 1.3 or later.

```sh
bun run install:all
bun run build && bun run start
```

Open http://localhost:3000 and create an account. With no `.env`, records are kept in an in-memory MongoDB and lost when the server stops, so nobody needs to set up a database to start.

While you edit, run `bun run dev` in one terminal and `bun run --cwd frontend dev` in another, and open http://localhost:5173.

### Keeping your data between restarts (optional)

To keep your accounts and projects when the server stops, run MongoDB in Docker and point your own `.env` at it. Tests are unaffected: they always use their own in-memory database.

1. Once: start MongoDB. It restarts with Docker Desktop and keeps its data in the `grabbithole-mongo` volume.

   ```sh
   docker run -d --name grabbithole-mongo --restart unless-stopped -p 127.0.0.1:27017:27017 \
     -e MONGO_INITDB_ROOT_USERNAME=dev -e MONGO_INITDB_ROOT_PASSWORD=dev \
     -v grabbithole-mongo:/data/db mongo:8.0
   ```

2. Once: put this line in `.env` (copy `.env.example`; never commit `.env`):

   ```
   MONGODB_URI=mongodb://dev:dev@127.0.0.1:27017/grabbithole?authSource=admin
   ```

When the server starts, it no longer prints "stores data in memory". Remove the line to go back to an in-memory database. `docker start grabbithole-mongo` starts the database if Docker Desktop did not, and `docker rm -f grabbithole-mongo && docker volume rm grabbithole-mongo` deletes it and all its data.

### When to restart

`bun run start` loads the backend once, when it starts, but serves the built frontend from `frontend/dist` on every request. So after a change:

- **Backend** (`src/`, `generated/`, or a pull that touches them): stop the server (Ctrl-C) and run `bun run start` again. Until then, the page may call endpoints the running server does not have yet, which fail with "not found".
- **Frontend only** (`frontend/src/`): run `bun run build` and reload the page.
- **Both**, or unsure: `bun run build && bun run start`.

With `bun run dev` and the frontend's dev server, both reload on their own; with `MONGODB_URI` set, those reloads no longer lose your data.

| Command | What it does |
|---|---|
| `bun run generate` | Rewrites `generated/` from the design and code. Run it after changing a concept, a composition, or `design/`. |
| `bun run check` | Checks each concept's code against its specification, checks `generated/`, and runs TypeScript. The Vue type check needs [Node.js](https://nodejs.org). |
| `bun run test` | Runs the tests on an in-memory MongoDB. |

Settings are in `.env` (copy `.env.example`). Never commit `.env`.

## Run the tests

```sh
bun run install:all   # once
bun run test          # every test
```

Nothing needs setting up first: each test file starts its own in-memory MongoDB, so the tests never touch your data and need no `.env`. The first run downloads a MongoDB binary, which can take a minute.

To run only the concept tests, or one concept's:

```sh
bun test --timeout 60000 tests/concepts
bun test --timeout 60000 tests/concepts/Grouping.test.ts
```

| Folder | What it tests |
|---|---|
| `tests/concepts/` | Each concept on its own: every action's effects and each of its refusals, and every query. One file per concept. |
| `tests/compositions/` | The assembled app: reactions between concepts and each endpoint's answers, including who is allowed to do what. The `-http` files go through the real HTTP server. |
| `tests/agents/`, `tests/host/` | Claude topic grouping, with a stand-in for the model, so no API key is needed. |

`bun run check` is separate from the tests: it checks each concept's code against its specification in `design/concepts/` and type-checks the backend and frontend.

To let members ask Claude to suggest topic groups, set `ANTHROPIC_API_KEY` (in `.env` on your machine, or as a variable on the deployed app). Without it everything else works and the "Suggest groups" button is hidden. The suggestion code is in `src/agents/` and its route is in `src/host/suggest.ts`.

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

## Where things are

| | Design | Code | Tests |
|---|---|---|---|
| Concepts | `design/concepts/` | `src/concepts/` | `tests/concepts/` |
| Reactions and endpoints | `design/compositions/` | `src/compositions/` | `tests/compositions/` |
| Which types each concept is instantiated with | `design/types.md` | `src/concepts.ts` | |
| The assembled app | | `src/application.ts` | `tests/support/app.ts` |
| The HTTP server | | `src/host/` | `tests/compositions/signing-in-http.test.ts` |
| The Vue frontend | | `frontend/src/` | |
| The browser extension | | `extension/` | |

GrabbitHole currently includes the following application concepts:

- **Registering, Authenticating, and SignIn:** User registration, password authentication, and sign-in sessions.
- **Sessioning:** Records browsing sessions, visited URLs, and navigation relationships, and files each saved session in a project.
- **DiscoveryLinking:** Manages research graphs, sources, connections, notes, and graph merging.
- **Collaborating:** Manages shared projects, invitations, membership, and reviewer permissions.
- **Contributing:** Manages proposed changes to shared research graphs, including submission, approval, rejection, withdrawal, and acknowledging a reviewer's decision.
- **Grouping:** Organizes a graph's sources into named topic groups.

The application integrates these concepts through sync-engine compositions. The frontend provides the user interface for interacting with research projects and visualizing graph data, while the Chrome extension records browsing activity.

## Add your concept

1. Write `design/concepts/<Name>.md` in the engine's format: the same content as `f3/concept-design.md`, with each action's failure cases written as `refuses CODE "sentence"`, and a Queries section. `design/concepts/Registering.md` is a short example, and the format is described in `node_modules/@mit-sdg/sync-engine/docs/user/reference/concept-specification.md`.
2. Write `src/concepts/<Name>/<Name>.ts` and `registry.ts`, and `tests/concepts/<Name>.test.ts`. Copy Registering's.
3. Add the concept to `src/concepts.ts` and to `design/types.md`.
4. Run `bun run generate`, `bun run check`, and `bun run test`.

Reactions and endpoints go in `src/compositions/<name>.ts` with a matching `design/compositions/<name>.md`; add both to `src/application.ts` and `generated.config.ts`. ConceptBox's `src/compositions/` has examples of each.

The sign-in session concept is called **SignIn**, so that **Sessioning** is the browsing-session concept from `f3/concept-design.md`.

## Working together

- One branch per person, merged by pull request. `bun run check` and `bun run test` pass before merging.
- Never edit `generated/` by hand. After merging `main` into your branch, run `bun run generate` instead of resolving conflicts there.
- The files everyone touches are `src/concepts.ts`, `design/types.md`, `src/application.ts`, and `generated.config.ts`. Keep changes to them small.

## Deploy it

On [6.1040 Apps](https://61040.github.io/fa26/resources/deploying-apps/): runtime Bun, package directories `.` and `frontend`, build script `build`, start script `start`, port 3000, health check path `/health`. Add MongoDB with the variable name `MONGODB_URI`, and set `PUBLIC_ORIGIN` to `https://<name>.mit-sdg.dev`. The server refuses to start there without `MONGODB_URI`, so a missing setting can't silently run on an in-memory database. Pushing does not deploy: click "Deploy latest" after each push.

