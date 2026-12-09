/**
 * The extension's service worker. Every call to the GrabbitHole API goes through here.
 *
 * The server refuses a signed-in request whose `Origin` is not the app's own address, and it does
 * not accept `chrome-extension://` addresses at all. It does accept a request with no `Origin`,
 * which is what non-browser callers send. So a session rule removes `Origin` from the requests
 * this extension makes to the server's API; it does not touch requests made from web pages.
 */

const DEFAULT_SERVER = "http://localhost:3000";
const ORIGIN_RULE = 1;

/** The server's address, from the side panel's setting. */
async function server() {
  const { server } = await chrome.storage.local.get("server");
  return server ?? DEFAULT_SERVER;
}

/** Removes `Origin` from this extension's own requests (no tab) to the server's API. */
async function stripOrigin() {
  const address = await server();
  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [ORIGIN_RULE],
    addRules: [
      {
        id: ORIGIN_RULE,
        priority: 1,
        action: { type: "modifyHeaders", requestHeaders: [{ header: "origin", operation: "remove" }] },
        condition: {
          urlFilter: `|${address}/api/`,
          tabIds: [chrome.tabs.TAB_ID_NONE],
          resourceTypes: ["xmlhttprequest"],
        },
      },
    ],
  });
}

/** Calls an API endpoint with the browser's sign-in cookie; returns the parsed JSON body. */
async function call(path, body = {}) {
  await stripOrigin();
  const response = await fetch(`${await server()}/api${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}

// Clicking the toolbar button opens the side panel, which stays open while the user browses.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((error) => console.error("Setting up the side panel failed:", error));

chrome.runtime.onInstalled.addListener(stripOrigin);
chrome.runtime.onStartup.addListener(stripOrigin);
chrome.storage.onChanged.addListener((changes) => {
  if ("server" in changes) stripOrigin();
});

/*
 * Recording a browsing session. The service worker can be stopped at any time, so the active
 * session is kept in storage:
 *
 * - `visited`: the URLs recorded so far, in order.
 * - `from`: for each recorded URL, the page it was reached from, if any.
 * - `newTab`: the URLs that were the first page of a tab opened during the session.
 * - `tabs`: for each tab, the last page visited in it.
 * - `opened`: each tab opened during the session, with the page it was opened from (a link opened
 *   in a new tab), or null (a blank new tab, where the user typed an address or a search).
 * - `titles`: each page's title, as Chrome reports it, so the side panel can show it instead of the URL.
 * - `seen`: for each page already in one of the user's projects' graphs and credited to someone
 *   else, those projects and people, so the side panel can note it. `me` is the signed-in user.
 *
 * Each tab is a path of its own, and only following a link makes a connection. A link followed in
 * a tab connects from the last page visited in that tab; the first page of a tab opened by a link
 * connects from the page with the link. Any other navigation (typing an address, a search from the
 * address bar, the back button) is sent as its own source, so it gets no connection. A page already
 * recorded is sent again only when a link led to it; otherwise it just becomes the tab's last page,
 * so the next link branches from it.
 *
 * When the session stops, its pages are kept as `lastSession` so the side panel can still list them.
 */

/** The active session's state, or null when no session is recording. */
async function recording() {
  const { recording } = await chrome.storage.local.get("recording");
  if (!recording) return null;
  // Sessions started before tabs or titles were tracked have no `newTab`, `tabs`, `opened` or `titles`.
  return { from: {}, newTab: {}, tabs: {}, opened: {}, titles: {}, seen: {}, ...recording };
}

/** Starts a session; returns the server's answer. */
async function startSession() {
  const answer = await call("/sessions/start");
  if (answer.status === 200) {
    await chrome.storage.local.set({
      recording: { browsingSession: answer.body.browsingSession, visited: [], from: {}, newTab: {}, tabs: {}, opened: {}, titles: {} },
    });
  }
  return answer;
}

/** Forgets the active session, keeping it and its pages as `lastSession` for the side panel. */
async function forget(state) {
  const { browsingSession, visited, from, newTab, titles, seen, name, project } = state;
  await chrome.storage.local.set({ lastSession: { browsingSession, visited, from, newTab, titles, seen, name, project } });
  await chrome.storage.local.remove("recording");
}

/**
 * Saves the active session into a project: creates the project first when `newProject` names one,
 * names the session if a name is given, files it in the project, then stops it. It is only filed
 * there; it is reviewed and proposed on the website. Anything the server refuses leaves the session
 * recording, so nothing is lost; returns the server's answer.
 */
async function saveSession({ name, project, newProject }) {
  const state = await recording();
  if (!state) return { status: 200, body: {} };
  // A refusal before the session stops is marked, so the panel shows it rather than "Saved".
  const refused = (answer) => ({ ...answer, notSaved: true });
  let projectName = newProject?.trim();
  if (projectName) {
    const created = await call("/projects/create", { name: projectName });
    if (created.status !== 200) return refused(created);
    project = created.body.project;
  }
  if (!project) return refused({ status: 0, body: { error: "Choose a project to save this session into." } });
  const trimmed = name?.trim();
  if (trimmed) {
    const named = await call("/sessions/name", { browsingSession: state.browsingSession, name: trimmed });
    if (named.status !== 200) return refused(named);
  }
  const filed = await call("/sessions/save-to", { browsingSession: state.browsingSession, project });
  if (filed.status !== 200) return refused(filed);
  await chrome.storage.local.set({ recording: { ...state, name: trimmed || undefined, project } });
  return stopSession();
}

/** Stops the active session; returns the server's answer. The session is forgotten either way. */
async function stopSession() {
  const state = await recording();
  if (!state) return { status: 200, body: {} };
  await forget(state);
  return call("/sessions/stop", { browsingSession: state.browsingSession });
}

/** Notes a tab opened during the session; `sourceTabId` is the tab whose link opened it, if any. */
async function tabOpened(tabId, sourceTabId) {
  const state = await recording();
  if (!state) return;
  // Chrome does not promise which of the two events comes first, so a blank start never replaces a link's.
  if (sourceTabId === undefined && tabId in state.opened) return;
  const from = sourceTabId === undefined ? null : (state.tabs[sourceTabId] ?? null);
  await chrome.storage.local.set({ recording: { ...state, opened: { ...state.opened, [tabId]: from } } });
}

/** Forgets a closed tab. */
async function tabClosed(tabId) {
  const state = await recording();
  if (!state) return;
  const { [tabId]: _tab, ...tabs } = state.tabs;
  const { [tabId]: _opened, ...opened } = state.opened;
  await chrome.storage.local.set({ recording: { ...state, tabs, opened } });
}

/**
 * Notes a page's title. Chrome reports it after the page commits, and can report it again if the page
 * changes it, so the latest one is kept. It is keyed by URL, so it is there whether or not the visit
 * has been recorded yet.
 */
async function pageTitled(url, title) {
  const state = await recording();
  if (!state || state.titles[url] === title) return;
  await chrome.storage.local.set({ recording: { ...state, titles: { ...state.titles, [url]: title } } });
  // A page already recorded gets its title on the server too; one not yet recorded gets it then.
  if (state.visited.includes(url)) await sendTitle(state.browsingSession, url, title);
}

/**
 * Whether a title says something about its page. While a page loads, Chrome reports its address as
 * its title, and a page that checks the visitor first (a CAPTCHA, a sign-in wall) reports the check's.
 */
function worthKeeping(url, title) {
  const text = title.trim();
  if (text === "") return false;
  const bare = (address) => address.replace(/^https?:\/\//, "").replace(/\/$/, "");
  if (bare(text) === bare(url)) return false;
  return !/^(just a moment|attention required|verifying you are human|are you a robot|access denied|security check|redirecting|loading)\b/i.test(text);
}

/**
 * Gives a recorded page its title in the session's graph, so the website can name the page by it.
 * The title is a convenience: if the server refuses or cannot be reached, recording carries on.
 */
async function sendTitle(browsingSession, url, title) {
  if (!worthKeeping(url, title)) return;
  await call("/sessions/title", { browsingSession, url, title: title.trim() }).catch(() => undefined);
}

/**
 * The projects, among the user's own, whose graph already has `url` from someone other than `me`,
 * as [{ name, by: [username] }]. Empty when there are none or the server cannot say.
 */
async function seenElsewhere(url, me) {
  const answer = await call("/projects/with-page", { url });
  if (answer.status !== 200) return [];
  return answer.body.projects
    .map(({ name, contributors }) => ({
      name,
      by: contributors.filter(({ user }) => user !== me).map(({ username }) => username),
    }))
    .filter(({ by }) => by.length > 0);
}

/** The signed-in user, asked of the server once per session. */
async function whoAmI(state) {
  if (state.me) return state.me;
  const answer = await call("/auth/me");
  return answer.status === 200 ? answer.body.user : undefined;
}

/**
 * Whether a navigation followed a link, from what Chrome reports about it. Typing an address,
 * searching from the address bar, a bookmark, a reload, or the back and forward buttons are not.
 */
function followedLink({ transitionType, transitionQualifiers = [] }) {
  return transitionType === "link" && !transitionQualifiers.includes("forward_back");
}

/** Records one navigation in a tab in the active session, if there is one. */
async function recordPage(tabId, url, link) {
  const state = await recording();
  if (!state) return;
  const last = state.tabs[tabId];
  if (url === last) return; // A reload.
  const firstInNewTab = last === undefined && tabId in state.opened;
  const source = link ? (last ?? state.opened[tabId] ?? null) : null;
  const tabs = { ...state.tabs, [tabId]: url };
  const isNew = !state.visited.includes(url);

  // A page already recorded, reached without following a link: nothing to record, but the tab's
  // next link now leads from it.
  if (!isNew && !source) {
    await chrome.storage.local.set({ recording: { ...state, tabs } });
    return;
  }
  // Sessioning adds no connection when sourceUrl is url itself, and never duplicates one.
  const answer = await call("/sessions/visit", {
    browsingSession: state.browsingSession,
    url,
    sourceUrl: source ?? url,
  });
  if (answer.status === 200) {
    const me = isNew ? await whoAmI(state) : state.me;
    const elsewhere = isNew && me ? await seenElsewhere(url, me) : [];
    await chrome.storage.local.set({
      recording: {
        ...state,
        me,
        seen: elsewhere.length > 0 ? { ...state.seen, [url]: elsewhere } : state.seen,
        tabs,
        visited: isNew ? [...state.visited, url] : state.visited,
        from: isNew && source ? { ...state.from, [url]: source } : state.from,
        newTab: isNew && firstInNewTab ? { ...state.newTab, [url]: true } : state.newTab,
      },
    });
    // The title may have arrived before the visit was recorded.
    if (isNew && state.titles[url]) await sendTitle(state.browsingSession, url, state.titles[url]);
  } else if ([403, 404, 409].includes(answer.status)) {
    // The session is someone else's (403), unknown (404, as after the in-memory server restarts),
    // or stopped (409). Over HTTP these arrive as FORBIDDEN, NOT_FOUND and CONFLICT.
    await forget(state);
  }
}

/**
 * Removes a page from the active session, or else the last one: from the session's graph on the
 * server, then from the list here. A page the graph no longer has (404) is removed from the list too.
 */
async function removePage(url) {
  const active = await recording();
  const { lastSession } = await chrome.storage.local.get("lastSession");
  const state = active ?? lastSession;
  if (!state) return { status: 404, body: { error: "NOT_FOUND" } };
  const answer = await call("/sessions/remove-page", { browsingSession: state.browsingSession, url });
  if (answer.status !== 200 && answer.status !== 404) return answer;
  const { [url]: _from, ...from } = state.from ?? {};
  const { [url]: _newTab, ...newTab } = state.newTab ?? {};
  const { [url]: _title, ...titles } = state.titles ?? {};
  const { [url]: _seen, ...seen } = state.seen ?? {};
  const kept = { ...state, visited: state.visited.filter((page) => page !== url), from, newTab, titles, seen };
  await chrome.storage.local.set(active ? { recording: kept } : { lastSession: kept });
  return { status: 200, body: {} };
}

/*
 * Starting, stopping and recording run one at a time, so each page load sees the last page the one
 * before it set, and a visit still in flight cannot write a stopped session back into storage.
 */
let queue = Promise.resolve();
function inTurn(task) {
  const result = queue.then(task);
  queue = result.catch(() => {});
  return result;
}

chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  const answer = (promise) => promise.then(reply, (error) => reply({ status: 0, body: { error: String(error) } }));
  if (message?.type === "call") answer(call(message.path, message.body));
  else if (message?.type === "start") {
    if (!chrome.webNavigation) reply({ status: 0, body: { error: "Page loads cannot be recorded: the webNavigation permission is missing. Reload the extension." } });
    else answer(inTurn(startSession));
  }
  else if (message?.type === "stop") answer(inTurn(stopSession));
  else if (message?.type === "save") answer(inTurn(() => saveSession(message)));
  else if (message?.type === "remove") answer(inTurn(() => removePage(message.url)));
  else return;
  return true; // The reply is sent asynchronously.
});

// Registered after the message listener, so the side panel still gets answers if this permission is missing.
if (chrome.webNavigation) {
  // onCommitted, not onCompleted, because only it says how the navigation happened.
  chrome.webNavigation.onCommitted.addListener((details) => {
    const { tabId, frameId, url } = details;
    if (frameId !== 0 || !/^https?:/.test(url)) return;
    const link = followedLink(details);
    inTurn(() => recordPage(tabId, url, link)).catch((error) => console.error("Recording a visit failed:", error));
  });
  // A link opened in a new tab.
  chrome.webNavigation.onCreatedNavigationTarget.addListener(({ tabId, sourceTabId }) => {
    inTurn(() => tabOpened(tabId, sourceTabId)).catch((error) => console.error("Noting a new tab failed:", error));
  });
} else {
  console.error("The webNavigation permission is missing, so page loads are not recorded. Reload the extension.");
}

// Any tab opened during the session starts blank, unless a link opened it (see above).
chrome.tabs.onCreated.addListener(({ id }) => {
  inTurn(() => tabOpened(id)).catch((error) => console.error("Noting a new tab failed:", error));
});
// A page's title, once it loads. Chrome gives a tab's title only with the "tabs" permission.
chrome.tabs.onUpdated.addListener((_tabId, { title }, { url }) => {
  if (!title || !url || !/^https?:/.test(url)) return;
  inTurn(() => pageTitled(url, title)).catch((error) => console.error("Noting a page title failed:", error));
});
chrome.tabs.onRemoved.addListener((tabId) => {
  inTurn(() => tabClosed(tabId)).catch((error) => console.error("Forgetting a tab failed:", error));
});
