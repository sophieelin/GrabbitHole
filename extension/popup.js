const serverInput = document.getElementById("server");
const status = document.getElementById("status");

const { server } = await chrome.storage.local.get("server");
serverInput.value = server ?? "http://localhost:3000";

serverInput.addEventListener("change", async () => {
  // Keep only the origin, so "http://localhost:3000/" and "http://localhost:3000" are the same setting.
  const address = new URL(serverInput.value).origin;
  serverInput.value = address;
  await chrome.storage.local.set({ server: address });
});

document.getElementById("check").addEventListener("click", async () => {
  status.textContent = "Checking…";
  const { status: code, body } = await ask({ type: "call", path: "/auth/me" });
  if (code === 200) status.textContent = `Signed in as ${body.username}.`;
  else if (code === 401) status.textContent = "Not signed in. Sign in to GrabbitHole in this browser first.";
  else status.textContent = `Unexpected answer (${code}): ${JSON.stringify(body)}`;
});

const startButton = document.getElementById("start");
const stopButton = document.getElementById("stop");
const restartButton = document.getElementById("restart");
const sessionStatus = document.getElementById("session");

const pageList = document.getElementById("pages");

/** A URL without its scheme or a trailing slash, which is easier to read in a narrow popup. */
function shortUrl(url) {
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

/**
 * A Google search's name, "<query> - Google Search", read from the URL itself. Google changes the
 * results page's address after it loads, so the title Chrome reports may not match the URL that was
 * recorded. Any other page has no name of this kind.
 */
function searchName(url) {
  const { hostname, pathname, searchParams } = new URL(url);
  const query = searchParams.get("q")?.trim();
  if (!query || pathname !== "/search" || !/(^|\.)google\.[a-z.]+$/.test(hostname)) return null;
  return `${query} - Google Search`;
}

/**
 * Lists a session's pages in the order they were recorded, each by its title, with the full URL
 * on hover. A page reached from somewhere other
 * than the page just above it, as after going back, says which numbered page it came from. The
 * first page of a new tab says so, and which page opened it, if a link did.
 */
function listPages({ visited, from = {}, newTab = {}, titles = {}, seen = {} }) {
  pageList.replaceChildren(
    ...visited.map((url, index) => {
      const item = document.createElement("li");
      // The page's title, or its URL until the title arrives (or for a page with none). Chrome shows
      // no tooltips in the side panel, so a titled page reveals its URL below the title after
      // three quarters of a second of hovering, and hides it half a second after the pointer leaves. Clicking the URL copies it; a "click to copy" hint
      // appears if the pointer stays for five seconds.
      const title = searchName(url) ?? titles[url]?.trim();
      item.textContent = title || shortUrl(url);
      if (title) {
        item.className = "titled";
        const reveal = document.createElement("span");
        reveal.className = "url";
        const link = document.createElement("span");
        link.className = "link";
        link.textContent = shortUrl(url);
        link.dataset.url = url;
        const hint = document.createElement("span");
        hint.className = "hint";
        hint.textContent = "click to copy";
        reveal.append(link, hint);
        item.append(reveal);
      }
      // A page removed from the list no longer has a number, so nothing says it led here.
      const source = visited.includes(from[url]) ? from[url] : undefined;
      const sourceNumber = source && `#${visited.indexOf(source) + 1}`;
      let text = null;
      if (newTab[url]) text = source ? `new tab, from ${sourceNumber}` : "new tab";
      else if (source && source !== visited[index - 1]) text = `from ${sourceNumber}`;
      if (text) {
        const note = document.createElement("span");
        note.className = "from";
        note.textContent = text;
        item.append(note);
      }
      // Someone else already has this page in one of the user's projects.
      for (const { name, by } of seen[url] ?? []) {
        const note = document.createElement("span");
        note.className = "seen";
        note.textContent = `already visited by ${by.join(", ")} in ${name}`;
        item.append(note);
      }
      const remove = document.createElement("button");
      remove.className = "remove";
      remove.type = "button";
      remove.textContent = "×";
      remove.title = "Remove this page";
      remove.setAttribute("aria-label", "Remove this page from the session");
      remove.dataset.url = url;
      item.append(remove);
      return item;
    }),
  );
}

/** Removes a page from the session, here and in the session's graph, when its × is clicked. */
pageList.addEventListener("click", async (event) => {
  const remove = event.target.closest(".remove");
  if (!remove) return;
  remove.disabled = true;
  const { status: code, body } = await ask({ type: "remove", url: remove.dataset.url });
  if (code !== 200) {
    remove.disabled = false;
    sessionStatus.textContent = failure(code, body);
  }
  // On success, background.js updates storage, which redraws the list.
});

/** Copies a page's full URL when its revealed URL is clicked, and says so for a moment. */
pageList.addEventListener("click", async (event) => {
  const link = event.target.closest(".link");
  if (!link) return;
  const shown = link.textContent;
  try {
    await navigator.clipboard.writeText(link.dataset.url);
    link.textContent = "Copied";
  } catch {
    link.textContent = "Couldn't copy";
  }
  setTimeout(() => (link.textContent = shown), 1200);
});

/** Shows Start or Stop, depending on whether a session is recording, and the session's pages. */
async function showSession() {
  const { recording, lastSession } = await chrome.storage.local.get(["recording", "lastSession"]);
  startButton.hidden = Boolean(recording);
  // While the name form is open, it stands in for the Save button; it closes if the session ends.
  if (!recording) saveForm.hidden = true;
  stopButton.hidden = !recording || !saveForm.hidden;
  restartButton.hidden = !recording;
  if (recording) {
    const pages = recording.visited.length;
    sessionStatus.textContent = `Recording. ${pages} ${pages === 1 ? "page" : "pages"} so far.`;
    listPages(recording);
  } else if (lastSession) {
    if (!sessionStatus.textContent || sessionStatus.textContent.startsWith("Recording")) {
      sessionStatus.textContent = lastSession.name ? `Last session: ${lastSession.name}` : "Last session:";
    }
    listPages(lastSession);
  } else {
    pageList.replaceChildren();
  }
  await showReview(recording ? null : lastSession);
}

/**
 * Sends a message to the service worker and returns its answer. If the worker gave no answer
 * (an old copy that does not know the message, or one that failed to load), it says so.
 */
async function ask(message) {
  try {
    const answer = await chrome.runtime.sendMessage(message);
    return answer ?? { status: 0, body: { error: "No answer from background.js. Reload the extension." } };
  } catch (error) {
    return { status: 0, body: { error: String(error) } };
  }
}

/** The message to show for a failed start or stop. */
function failure(code, body) {
  if (code === 401) return "Not signed in. Sign in to GrabbitHole in this browser first.";
  if (code === 0) return body.error;
  return `Unexpected answer (${code}): ${JSON.stringify(body)}`;
}

/*
 * A saved session is reviewed and proposed on the website, where its graph has room. The panel
 * only links there. The website is the server's own address once deployed; while developing, the
 * API runs on port 3000 and the website on Vite's port 5173.
 */
const reviewSection = document.getElementById("review");
const reviewLink = document.getElementById("reviewLink");

/** The website's address, for the server address set in the panel. */
async function website() {
  const { server } = await chrome.storage.local.get("server");
  const address = new URL(server ?? "http://localhost:3000");
  if (address.hostname === "localhost" && address.port === "3000") address.port = "5173";
  return address.origin;
}

/** Shows the link to review the last saved session on the website. */
async function showReview(lastSession) {
  reviewSection.hidden = !lastSession?.browsingSession;
  if (reviewSection.hidden) return;
  // A session saved into a project opens inside that project, where it is proposed.
  const session = `sessions/${encodeURIComponent(lastSession.browsingSession)}`;
  const place = lastSession.project ? `projects/${encodeURIComponent(lastSession.project)}/${session}` : session;
  reviewLink.href = `${await website()}/#/${place}`;
}

startButton.addEventListener("click", async () => {
  sessionStatus.textContent = "Starting…";
  const { status: code, body } = await ask({ type: "start" });
  if (code !== 200) sessionStatus.textContent = failure(code, body);
  await showSession();
});

/*
 * Saving a session asks for an optional name and the project to save it into, which can be a new
 * one, then files it there and stops it. It is reviewed and proposed on the website.
 */
const saveForm = document.getElementById("saveForm");
const nameInput = document.getElementById("sessionName");
const projectSelect = document.getElementById("saveProject");
const newProjectInput = document.getElementById("newProjectName");
const NEW_PROJECT = "new";

/** Fills the project choice with the user's projects, then "A new project…". */
async function listProjects() {
  const { status: code, body } = await ask({ type: "call", path: "/projects/mine" });
  const projects = code === 200 ? [...body.projects].sort((a, b) => a.name.localeCompare(b.name)) : [];
  projectSelect.replaceChildren(
    ...projects.map(({ project, name }) => Object.assign(document.createElement("option"), { value: project, textContent: name })),
    Object.assign(document.createElement("option"), { value: NEW_PROJECT, textContent: "A new project…" }),
  );
  showNewProject();
}

/** Shows the new project's name field only when a new project is chosen. */
function showNewProject() {
  newProjectInput.hidden = projectSelect.value !== NEW_PROJECT;
}
projectSelect.addEventListener("change", () => {
  showNewProject();
  if (!newProjectInput.hidden) newProjectInput.focus();
});

stopButton.addEventListener("click", async () => {
  saveForm.hidden = false;
  stopButton.hidden = true;
  nameInput.focus();
  await listProjects();
});

document.getElementById("cancelSave").addEventListener("click", () => {
  saveForm.hidden = true;
  stopButton.hidden = false;
});

saveForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  sessionStatus.textContent = "Saving…";
  const name = nameInput.value.trim();
  const creating = projectSelect.value === NEW_PROJECT;
  const newProject = creating ? newProjectInput.value.trim() : "";
  if (creating && !newProject) {
    sessionStatus.textContent = "Name the new project first.";
    newProjectInput.focus();
    return;
  }
  const projectName = creating ? newProject : projectSelect.selectedOptions[0]?.textContent;
  const { status: code, body, notSaved } = await ask({ type: "save", name, project: creating ? undefined : projectSelect.value, newProject });
  // Stopping may answer 404 or 409: the server no longer has the session, or it had already
  // stopped. Either way it is over. A refusal while saving it into the project is shown instead.
  if (!notSaved && [200, 404, 409].includes(code)) {
    sessionStatus.textContent = `Saved ${name ? `“${name}” ` : ""}into ${projectName}.`;
    nameInput.value = "";
    newProjectInput.value = "";
    saveForm.hidden = true;
  } else {
    sessionStatus.textContent = failure(code, body);
  }
  await showSession();
});

// Stops the current session and starts a fresh one. Only the session just stopped is kept, so the
// one before it can no longer be added to a project from here.
restartButton.addEventListener("click", async () => {
  sessionStatus.textContent = "Starting a new session…";
  await ask({ type: "stop" });
  const { status: code, body } = await ask({ type: "start" });
  if (code !== 200) sessionStatus.textContent = failure(code, body);
  await showSession();
});

chrome.storage.onChanged.addListener((changes) => {
  if ("recording" in changes || "lastSession" in changes) showSession();
});

await showSession();
