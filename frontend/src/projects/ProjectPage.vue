<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { call } from "../api/call.ts";
import { api } from "../api/client.ts";
import GraphCanvas from "../graph/GraphCanvas.vue";
import SourceSearch from "../graph/SourceSearch.vue";
import { groupColor } from "../graph/groupColors.ts";
import { titleOf } from "../graph/labels.ts";
import { copySourceUrls } from "../graph/sourceActions.ts";
import ContributionHistory from "./ContributionHistory.vue";
import ConnectionPanel from "./ConnectionPanel.vue";
import type {
  Group,
  GroupId,
  GroupStyle,
  Member,
  Note,
  PendingProposal,
  ProjectId,
  ProposalId,
  ResearchGraph,
  SourceId,
  UserId,
} from "../graph/types.ts";
import { useSession } from "../reusable/session.ts";
import Dialog from "../reusable/ui/Dialog.vue";
import Icon from "../reusable/ui/Icon.vue";
import { describeChange } from "./describe.ts";
import DeleteGroupDialog from "./DeleteGroupDialog.vue";
import GroupsDialog from "./GroupsDialog.vue";
import PeopleDialog from "./PeopleDialog.vue";
import ProjectSessions from "./ProjectSessions.vue";
import ProposalList, { type ReviewRow } from "./ProposalList.vue";
import SessionPreview from "./SessionPreview.vue";
import RemoveFromGroupsDialog from "./RemoveFromGroupsDialog.vue";
import RemoveSourceDialog from "./RemoveSourceDialog.vue";
import RenameGroupDialog from "./RenameGroupDialog.vue";
import SourcePanel from "./SourcePanel.vue";
import { canSuggestGroups, type Suggestion } from "./suggest.ts";
import SuggestDialog from "./SuggestDialog.vue";
import ToolbarDropdown from "./ToolbarDropdown.vue";
import type { GrabbitHoleWireHttp } from "../../../generated/wire.ts";



/**
 * One project's research graph: the drawing, the selected source's details, the proposals waiting
 * for review, and the project's people. Every change to the graph is a proposal a reviewer decides.
 */
const props = defineProps<{ project: string }>();
const project = props.project as ProjectId;
const { me } = useSession();

const graph = ref<ResearchGraph | null>(null);
const loadRefusal = ref("");
const selectedId = ref<SourceId | null>(null);

type ConnectionId = ResearchGraph["connections"][number]["connection"];
const selectedConnectionId = ref<ConnectionId | null>(null);

function selectConnection(connection: ConnectionId) {
  selectedId.value = null;
  selectedConnectionId.value =
    selectedConnectionId.value === connection ? null : connection;
}

function selectSource(source: SourceId | null) {
  selectedConnectionId.value = null;
  selectedId.value = source;
}


/** Which question the drawing answers: what we covered (by group) or how we got there (by path). */
const mode = ref<"group" | "path">("group");
/** Which section of the project is visible. */
const projectView = ref<"graph" | "contributions">("graph");

const contributionSection = ref<"mine" | "review">("mine");
const reviewSection = ref<"pending" | "history">("pending");

/** Shows a source in the other view, selected, so it is easy to find there. */
function switchView(source: SourceId | null = selectedId.value) {
  selectedConnectionId.value = null;
  selectedId.value = source;
  mode.value = mode.value === "group" ? "path" : "group";
}
const busy = ref(false);

const refusal = ref("");
const notice = ref("");

let noticeTimer: ReturnType<typeof setTimeout> | undefined;

/** Shows a temporary success message. */
function showNotice(message: string) {
  clearTimeout(noticeTimer);
  notice.value = message;

  noticeTimer = setTimeout(() => {
    notice.value = "";
  }, 4000);
}


/** Clears an existing success message and its timer. */
function clearNotice() {
  clearTimeout(noticeTimer);
  notice.value = "";
}

watch(projectView, (view) => {
  if (view === "contributions") {
    void Promise.all([loadPending(), loadHistory()]);
  }
});

/** Clear old confirmations when switching project views. */
watch(projectView, () => {
  clearNotice();
});

onBeforeUnmount(() => {
  clearTimeout(noticeTimer);
});

const pending = ref<PendingProposal[]>([]);
const people = ref<{ owner: UserId; members: Member[]; reviewers: UserId[] } | null>(null);
/** Optional contributor filter for the research graph. */
const contributorFilter = ref<UserId | null>(null);
const showPeople = ref(false);
const groups = ref<Group[]>([]);
const showGroups = ref(false);
const groupRefusal = ref("");
const canSuggest = ref(false);
const showSuggest = ref(false);


type HistoryProposal =
  GrabbitHoleWireHttp["/projects/contributions/history"]["output"]["proposals"][number];

const history = ref<HistoryProposal[]>([]);
const historyLoading = ref(false);
const historyError = ref("");


const unreadDecisions = computed(() =>
  history.value.filter(
    (proposal) =>
      proposal.proposer === myId.value &&
      (proposal.status === "ACCEPTED" ||
        proposal.status === "REJECTED") &&
      !proposal.seen,
  ).length,
);

const pendingReviews = computed(() =>
  canReview.value ? pending.value.length : 0,
);

const notificationCount = computed(
  () => unreadDecisions.value + pendingReviews.value,
);



/** Group colors from `groupColors.ts`, given to groups in the order they were made. */
const groupStyles = computed<GroupStyle[]>(() =>
  groups.value.map(({ group, name, sources }, index) => ({
    group,
    name,
    ...groupColor(index),
    count: sources.length,
  })),
);
const groupOf = computed(() => {
  const found = new Map<SourceId, GroupStyle>();
  groups.value.forEach(({ sources }, index) => sources.forEach(({ source }) => found.set(source, groupStyles.value[index]!)));
  return found;
});
const canvas = ref<InstanceType<typeof GraphCanvas> | null>(null);

const selected = computed(() => graph.value?.sources.find(({ source }) => source === selectedId.value) ?? null);

const selectedConnection = computed(
  () =>
    graph.value?.connections.find(
      ({ connection }) => connection === selectedConnectionId.value,
    ) ?? null,
);

const noted = computed(() => graph.value?.sources.some(({ notes }) => notes.length > 0) ?? false);
const myId = computed(() => people.value?.members.find(({ username }) => username === me.value?.username)?.user ?? null);
const isOwner = computed(() => myId.value !== null && myId.value === people.value?.owner);
const canReview = computed(() => myId.value !== null && (people.value?.reviewers.includes(myId.value) ?? false));
/** Whether the user is the project's only member, so their proposals need nobody else's review. */
const alone = computed(() => people.value?.members.length === 1 && canReview.value);

/**
 * Applies the user's own proposals when nobody else could review them. Returns the sentence to
 * show for any that could not be accepted; those stay pending, to be accepted from the list.
 */
async function acceptOwn(proposals: ProposalId[]): Promise<string> {
  let reason = "";
  for (const proposal of proposals) {
    const result = await call("/projects/contributions/accept", api.projects.contributions.accept({ proposal }));
    if ("failed" in result) reason = result.failed;
  }
  await Promise.all([loadGraph(), loadGroups()]);
  return reason;
}
/** What a stored change says about a source removal: its source and batch, if it is one. */
function removalIn(change: string): { source: string; batch: string | null } | null {
  try {
    const parsed = JSON.parse(change) as { operation?: string; source?: string; batch?: string };
    if (parsed.operation !== "REMOVE_SOURCE" || typeof parsed.source !== "string") return null;
    return { source: parsed.source, batch: typeof parsed.batch === "string" && parsed.batch !== "" ? parsed.batch : null };
  } catch {
    return null;
  }
}
const proposals = computed<ReviewRow[]>(() => {
  if (graph.value === null) return [];
  const sourceOf = new Map(graph.value.sources.map((row) => [row.source as string, row]));
  return pending.value.map((row) => {
    const removal = removalIn(row.change);
    const removed = removal ? sourceOf.get(removal.source) : undefined;
    return {
      ...row,
      summary: describeChange(row.change, graph.value!),
      batch: removal?.batch ?? null,
      sourceName: removed === undefined ? null : titleOf(removed),
    };
  });
});

async function loadGraph() {
  const result = await call("/projects/graph", api.projects.graph({ project }));
  if ("failed" in result) loadRefusal.value = result.failed;
  else graph.value = result.graph;
}
async function loadPending() {
  const result = await call("/projects/contributions/pending", api.projects.contributions.pending({ project }));
  if (!("failed" in result)) pending.value = result.proposals;
}


async function loadHistory() {
  historyLoading.value = true;
  historyError.value = "";

  try {
    const result = await call(
      "/projects/contributions/history",
      api.projects.contributions.history({ project }),
    );

    if ("failed" in result) {
      historyError.value = result.failed;
    } else {
      history.value = result.proposals;
    }
  } catch {
    historyError.value = "Could not load contribution history.";
  } finally {
    historyLoading.value = false;
  }
}

/** A reviewed session may have been proposed, or added straight away when the user is the only member. */
function sessionReviewed() {
  void Promise.all([loadGraph(), loadPending(), loadHistory()]);
}

async function loadPeople() {
  const result = await call("/projects/members", api.projects.members({ project }));
  if (!("failed" in result)) {
    people.value = { owner: result.owner, members: result.members, reviewers: result.reviewers.map(({ user }) => user) };
  }
}
async function loadGroups() {
  const result = await call("/projects/groups", api.projects.groups({ project }));
  if ("failed" in result) return;
  groups.value = result.groups;
}

onMounted(() =>
  Promise.all([
    loadGraph(),
    loadPending(),
    loadHistory(),
    loadPeople(),
    loadGroups(),
    canSuggestGroups().then((can) => (canSuggest.value = can)),
  ]),
);


/** Sources in no group. Claude is only asked about these, so the button shows only when there are some. */
const ungrouped = computed(() => graph.value?.sources.filter(({ source }) => !groupOf.value.has(source)).length ?? 0);

/** Runs one change to the groups, then reloads them. Returns what the endpoint answered, or null if it refused. */
async function changeGroups<T extends object>(path: string, request: Promise<T>) {
  busy.value = true;
  groupRefusal.value = "";
  const result = await call(path, request);
  busy.value = false;
  if ("failed" in result) groupRefusal.value = result.failed;
  await loadGroups();
  return "failed" in result ? null : result;
}
const createGroup = (name: string) => changeGroups("/projects/groups/create", api.projects.groups.create({ project, name }));
const renameGroup = (group: GroupId, name: string) =>
  changeGroups("/projects/groups/rename", api.projects.groups.rename({ group, name }));
const removeGroup = (group: GroupId) => changeGroups("/projects/groups/remove", api.projects.groups.remove({ group }));

/*
 * A group's actions from its menu on the graph (and Delete from the Groups dialog): rename it,
 * pick all its sources, or delete it after asking. They use the same Grouping endpoints as the
 * Groups dialog, open to every member; deleting a group leaves its sources in the graph.
 */
const groupNamed = (group: GroupId | null) => groupStyles.value.find((row) => row.group === group) ?? null;
const renamingGroup = ref<GroupId | null>(null);
const deletingGroup = ref<GroupId | null>(null);
function askRenameGroup(group: GroupId) {
  groupRefusal.value = "";
  renamingGroup.value = group;
}
async function confirmRenameGroup(name: string) {
  const group = renamingGroup.value;
  if (group === null) return;
  if ((await renameGroup(group, name)) !== null) renamingGroup.value = null;
}
function closeRenameGroup() {
  renamingGroup.value = null;
  groupRefusal.value = "";
}
function askDeleteGroup(group: GroupId) {
  groupRefusal.value = "";
  deletingGroup.value = group;
}
async function confirmDeleteGroup() {
  const doomed = groupNamed(deletingGroup.value);
  deletingGroup.value = null;
  if (doomed === null) return;
  if ((await removeGroup(doomed.group)) === null) return;
  const message =
    doomed.count === 0
      ? `Deleted ${doomed.name}.`
      : `Deleted ${doomed.name}. ${doomed.count === 1 ? "Its source is" : `Its ${doomed.count} sources are`} now ungrouped.`;
  if (selecting.value) say(message);
  else showNotice(message);
}
/**
 * A source chosen from the search: selected (which opens its panel) in the current view, then brought
 * to the middle and pulsed, as after switching views, and kept there as the panel narrows the drawing.
 */

async function focusSearched(source: SourceId) {
  selectSource(source);
  await nextTick();
  canvas.value?.focusSource(source);
}


/**
 * "Select all sources" from a group's menu. Already selecting: the group's sources join the selection.
 * Not yet: selection mode starts with just the group's sources.
 */
function selectGroup(group: GroupId) {
  const members = groups.value.find((row) => row.group === group)?.sources.map(({ source }) => source) ?? [];
  if (!selecting.value) {
    startSelecting();
    picked.value = new Set(members);
  } else picked.value = new Set([...picked.value, ...members]);
}

function setGroup(group: GroupId | null) {
  if (selected.value === null) return;
  const { source } = selected.value;
  void (group === null
    ? changeGroups("/projects/groups/unassign", api.projects.groups.unassign({ project, source }))
    : changeGroups("/projects/groups/assign", api.projects.groups.assign({ group, source })));
}
/** Makes the groups Claude suggested that the member kept, and puts each one's sources in it. */
async function applySuggestions(suggestions: Suggestion[]) {
  for (const { name, group, sources } of suggestions) {
    // A new group is made first. If one with that name appeared in the meantime, it is used instead.
    const target = group ?? (await createGroup(name))?.group ?? groups.value.find((row) => row.name.toLowerCase() === name.toLowerCase())?.group;
    if (target === undefined) return;
    groupRefusal.value = "";
    for (const { source } of sources) {
      if ((await changeGroups("/projects/groups/assign", api.projects.groups.assign({ group: target, source }))) === null) return;
    }
  }
  showSuggest.value = false;
}

/** Makes a group and puts the selected source in it. */
async function newGroupForSelected(name: string) {
  const source = selected.value?.source;
  const made = await createGroup(name);
  if (made && source) await changeGroups("/projects/groups/assign", api.projects.groups.assign({ group: made.group, source }));
}

/** Submits one proposal, then shows it in the list waiting for review. */
async function propose(path: string, request: Promise<{ proposal: ProposalId } | { error: string }>) {
  busy.value = true;
  refusal.value = "";
  clearNotice();
  const result = await call(path, request);
  if ("failed" in result) refusal.value = result.failed;
  else if (alone.value) {
    const reason = await acceptOwn([result.proposal]);
    if (reason) refusal.value = reason;
    else showNotice("Done. The graph is updated.");
    await loadPending();
    await loadHistory();
  } else {
    showNotice("Proposal submitted. A reviewer will review your changes.");
    await loadPending();
    await loadHistory(); 

  }
  busy.value = false;
}

function proposeNote(text: string) {
  if (selected.value === null) return;
  const { source } = selected.value;
  void propose("/projects/contributions/submit-source-note", api.projects.contributions["submit-source-note"]({ project, source, text }));
}
function proposeNoteRemoval(note: Note) {
  void propose("/projects/contributions/submit-note-removal", api.projects.contributions["submit-note-removal"]({ project, note: note.note }));
}

function proposeNoteEdit(note: Note, text: string) {
  void propose(
    "/projects/contributions/submit-note-edit",
    api.projects.contributions["submit-note-edit"]({
      project,
      note: note.note,
      text,
    }),
  );
}



function proposeConnectionRemoval(connection: ConnectionId) {
  void propose(
    "/projects/contributions/submit-connection-removal",
    api.projects.contributions["submit-connection-removal"]({
      project,
      connection,
    }),
  );
}

function proposeConnectionNote(connection: ConnectionId, text: string) {
  void propose(
    "/projects/contributions/submit-connection-note",
    api.projects.contributions["submit-connection-note"]({
      project,
      connection,
      text,
    }),
  );
}


/*
 * Proposing to remove sources: one from the source panel or the graph's menu, or several picked in
 * selection mode. All ask first, in the same dialog. One source is one REMOVE_SOURCE proposal;
 * several are one REMOVE_SOURCE proposal each, sharing a batch, so reviewers see them together and
 * still decide each one. A source whose removal is already waiting for review is not proposed again.
 */
const removing = ref<SourceId[]>([]);
const removingSources = computed(() => {
  const byId = new Map(graph.value?.sources.map((row) => [row.source, row]) ?? []);
  return removing.value.flatMap((id) => byId.get(id) ?? []);
});
/** Sources whose removal is already waiting for review. */
const removalsPending = computed(() => new Set(pending.value.flatMap(({ change }) => removalIn(change)?.source ?? []) as SourceId[]));
function askRemoval(...sources: SourceId[]) {
  refusal.value = "";
  notice.value = "";
  removing.value = sources;
}
async function confirmRemoval() {
  const sources = removingSources.value.filter(({ source }) => !removalsPending.value.has(source)).map(({ source }) => source);
  const alreadyProposed = removing.value.filter((source) => removalsPending.value.has(source));
  const single = removing.value.length === 1;
  removing.value = [];
  if (sources.length === 0) return;
  if (single) {
    await propose("/projects/contributions/submit-source-removal", api.projects.contributions["submit-source-removal"]({ project, source: sources[0]! }));
    if (refusal.value === "") unpick(sources);
    return;
  }
  busy.value = true;
  refusal.value = "";
 clearNotice();
  const batch = crypto.randomUUID();
  let failed = 0;
  let reason = "";
  const proposedIds: SourceId[] = [];
  const proposals: ProposalId[] = [];
  for (const source of sources) {
    const result = await call(
      "/projects/contributions/submit-source-removal-in-batch",
      api.projects.contributions["submit-source-removal-in-batch"]({ project, source, batch }),
    );
    if ("failed" in result) {
      failed += 1;
      reason = result.failed;
    } else {
      proposedIds.push(source);
      proposals.push(result.proposal);
    }
  }
  const applied = alone.value && proposals.length > 0;
  // Any removal that could not be applied stays pending, and the reason is shown like a failure.
  const refused = applied ? await acceptOwn(proposals) : "";
  busy.value = false;
  // Proposed sources (and ones already waiting for review) leave the selection; failures stay picked to
  // retry, and if nothing could be proposed the selection is kept as it was.
  if (proposedIds.length > 0) unpick([...proposedIds, ...alreadyProposed]);
  await loadPending();
  await loadHistory();
  const proposed = sources.length - failed;
  const message =
    refused
      ? `Some removals are waiting in the proposals list. ${refused}`
      : failed > 0
      ? `Proposed removing ${proposed} of ${sources.length} sources. ${reason}`
      : applied
        ? `Removed ${sourcesWord(proposed)}.`
        : `Proposed removing ${sourcesWord(proposed)}. A reviewer decides each one.`;
  // Shown once: in the selection toolbar while selecting (where the action was taken), otherwise in the bar below the graph.
  const bad = failed > 0 || refused !== "";
  if (selecting.value) say(message, bad);
  else if (bad) refusal.value = message;
  else showNotice(message);
}
function proposeRemoval() {
  if (selected.value !== null) askRemoval(selected.value.source);
}

/*
 * Selection mode: clicking sources picks several at once, to copy their addresses or to put them
 * in a group or take them out of one. The picks stay when the view changes, and leave when
 * selection mode ends. Picking replaces the source panel while it lasts.
 */
const selecting = ref(false);
const picked = ref(new Set<SourceId>());
const selectionStatus = ref<{ text: string; failed: boolean } | null>(null);
let statusTimer: ReturnType<typeof setTimeout> | undefined;
function say(text: string, failed = false) {
  clearTimeout(statusTimer);
  selectionStatus.value = { text, failed };
  statusTimer = setTimeout(
  () => (selectionStatus.value = null),
  3000
);
}
const sourcesWord = (count: number) => `${count} ${count === 1 ? "source" : "sources"}`;

/** Starts picking, with the source that was selected already picked, so nothing is lost. */
function startSelecting() {
  selectedConnectionId.value = null;
  picked.value = new Set(selectedId.value === null ? [] : [selectedId.value]);
  selectedId.value = null;
  selectionStatus.value = null;
  selecting.value = true;
}
function stopSelecting() {
  selecting.value = false;
  picked.value = new Set();
  selectionStatus.value = null;
}
function togglePick(source: SourceId) {
  const next = new Set(picked.value);
  if (!next.delete(source)) next.add(source);
  picked.value = next;
}
const pickAll = () => (picked.value = new Set(graph.value?.sources.map(({ source }) => source) ?? []));
const clearPicks = () => (picked.value = new Set());
/** Takes sources out of the selection after an action succeeded for them; selection mode stays on. */
function unpick(sources: Iterable<SourceId>) {
  const next = new Set(picked.value);
  for (const source of sources) next.delete(source);
  if (next.size !== picked.value.size) picked.value = next;
}

/** The picked sources, in the order they were picked. */
const pickedSources = computed(() => {
  const byId = new Map(graph.value?.sources.map((row) => [row.source, row]) ?? []);
  return [...picked.value].flatMap((id) => byId.get(id) ?? []);
});

/** Propose a directed connection between two selected sources. */
const connecting = ref(false);
const connectionFrom = ref<SourceId | null>(null);
const connectionTo = ref<SourceId | null>(null); 


const choosingConnectionDestination = ref(false);
const startedFromSourcePanel = ref(false);


function startConnectTo(source: SourceId) {
  if (busy.value || selecting.value) return;

  selectedConnectionId.value = null;
  selectedId.value = source;

  connectionFrom.value = source;
  connectionTo.value = null;
  connecting.value = false;
  choosingConnectionDestination.value = true;
  startedFromSourcePanel.value = true;
  selectionStatus.value = null;
}




function chooseConnectionDestination(source: SourceId | null) {
  if (!choosingConnectionDestination.value || source === null) return;

  const from = connectionFrom.value;
  if (from === null) return;

  if (source === from) {
    say("A source can't connect to itself.", true);
    return;
  }

  const exists = graph.value?.connections.some(
    (connection) =>
      connection.source === from &&
      connection.destination === source
  );

  if (exists) {
    say("A connection already exists.", true);
    return;
  }

  connectionTo.value = source;
  choosingConnectionDestination.value = false;
  connecting.value = true;
}


function backToChoosingDestination() {
  connecting.value = false;
  connectionTo.value = null;

  if (startedFromSourcePanel.value && connectionFrom.value !== null) {
    choosingConnectionDestination.value = true;
  } else {
    cancelConnection();
  }
}



function cancelConnectTo() {
  choosingConnectionDestination.value = false;
  startedFromSourcePanel.value = false;
  selectionStatus.value = null;
  cancelConnection();
}

function cancelConnection() {
  connecting.value = false;
  connectionFrom.value = null;
  connectionTo.value = null;
}

async function confirmConnection() {
  const source = connectionFrom.value;
  const destination = connectionTo.value;

  if (source === null || destination === null || source === destination) return;

  // Prevent proposing a connection that already exists.
  if (
    graph.value?.connections.some(
      (row) =>
        row.source === source &&
        row.destination === destination,
    )
  ) {
    say("These sources are already connected in that direction.", true);
    return;
  }

  cancelConnection();

  await propose(
    "/projects/contributions/submit-connection",
    api.projects.contributions["submit-connection"]({
      project,
      source,
      destination,
    }),
  );

  stopSelecting();
}

const pickedInAGroup = computed(() => pickedSources.value.filter(({ source }) => groupOf.value.has(source)));

// A source removed from the graph (an accepted removal) is no longer picked.
watch(graph, (now) => {
  if (now === null) return;
  const present = new Set(now.sources.map(({ source }) => source));
  if ([...picked.value].some((id) => !present.has(id))) picked.value = new Set([...picked.value].filter((id) => present.has(id)));
});

// Escape leaves selection mode, unless a dialog or menu (such as the toolbar's Remove menu) is open and takes the key itself.
function onKey(event: KeyboardEvent) {

if (
  event.key === "Escape" &&
  choosingConnectionDestination.value &&
  !connecting.value &&
  !event.defaultPrevented
) {
  event.preventDefault();
  cancelConnectTo();
  return;
}

  if (event.key !== "Escape" || !selecting.value || event.defaultPrevented) return;
  if (document.querySelector("dialog[open]") !== null) return;
  // The Escape that closes an open menu is that menu's. This listens while the event comes down to it (capture), so the menu is still open here.
  if (event.target instanceof Element && event.target.closest(".menu")?.querySelector(".items")) return;
  stopSelecting();
}
document.addEventListener("keydown", onKey, true);
onBeforeUnmount(() => {
  document.removeEventListener("keydown", onKey, true);
  clearTimeout(statusTimer);
});

async function copyPicked() {
  const urls = pickedSources.value.map(({ url }) => url);
  const copied = await copySourceUrls(urls);
  if (copied) say(`Copied ${urls.length} ${urls.length === 1 ? "URL" : "URLs"}.`);
  else say("Couldn't copy the URLs. Your browser may not allow it here.", true);
}

/**
 * Changes the group of each source in turn, through the same Grouping endpoints and membership
 * checks as one source at a time. A refusal stops nothing: the rest are still tried, and the
 * count that changed is reported.
 */
async function regroup(sources: SourceId[], change: (source: SourceId) => Promise<object>, done: (count: number) => string): Promise<SourceId[]> {
  if (sources.length === 0) {
    say("Nothing to change.");
    return [];
  }
  busy.value = true;
  let reason = "";
  const changed: SourceId[] = [];
  for (const source of sources) {
    const result = await change(source);
    if ("failed" in result) reason = String(result.failed);
    else changed.push(source);
  }
  busy.value = false;
  await loadGroups();
  if (changed.length === sources.length) say(done(sources.length));
  else say(`Changed ${changed.length} of ${sources.length}. ${reason}`, true);
  return changed;
}
/** Puts every picked source in the group, moving those in another group. */
async function assignPicked(group: GroupId, name: string) {
  const alreadyThere = pickedSources.value.filter(({ source }) => groupOf.value.get(source)?.group === group).map(({ source }) => source);
  const moving = pickedSources.value.filter(({ source }) => groupOf.value.get(source)?.group !== group).map(({ source }) => source);
  const moved = await regroup(
    moving,
    (source) => call("/projects/groups/assign", api.projects.groups.assign({ group, source })),
    (count) => `Put ${sourcesWord(count)} in ${name}.`,
  );
  // Sources now in the group (and ones already there) leave the selection; failures stay picked to retry,
  // and if every move failed the selection is kept as it was.
  if (moved.length > 0 || moving.length === 0) unpick([...moved, ...alreadyThere]);
}

/** "Create new group…" in the toolbar's Assign to group menu: the Groups dialog, making a group for the picks. */
function newGroupForPicked() {
  groupRefusal.value = "";
  assigningNewGroup.value = true;
  showGroups.value = true;
}

/**
 * Whether the Groups dialog was opened to make a group for the picked sources. Then making a group
 * there also puts them in it, through the same create and assign endpoints, and closes the dialog.
 * A refused name (one already taken, say) keeps the dialog open with the reason.
 */
const assigningNewGroup = ref(false);
async function createFromGroupsDialog(name: string) {
  const made = await createGroup(name);
  if (!assigningNewGroup.value || made === null) return;
  closeGroupsDialog();
  await assignPicked(made.group, name);
}
function closeGroupsDialog() {
  showGroups.value = false;
  assigningNewGroup.value = false;
  groupRefusal.value = "";
}
/*
 * Taking the picked sources out of their groups. The selection may span several groups, and may
 * include sources in none; each grouped source leaves its own group, the rest are left alone, and
 * no source, connection, note or group is deleted. It asks first, listing each affected group and
 * how many of its sources leave it.
 */
const confirmingUngroup = ref(false);
const ungroupSummary = computed(() =>
  groupStyles.value
    .map((style) => ({ ...style, leaving: pickedInAGroup.value.filter(({ source }) => groupOf.value.get(source)?.group === style.group).length }))
    .filter(({ leaving }) => leaving > 0),
);
async function confirmUngroup() {
  confirmingUngroup.value = false;
  const notGrouped = pickedSources.value.filter(({ source }) => !groupOf.value.has(source)).map(({ source }) => source);
  const ungrouped = await regroup(
    pickedInAGroup.value.map(({ source }) => source),
    (source) => call("/projects/groups/unassign", api.projects.groups.unassign({ project, source })),
    (count) => `${sourcesWord(count)} ungrouped.`,
  );
  // Ungrouped sources (and ones that were in no group) leave the selection, unless nothing worked; failures stay picked.
  unpick(ungrouped.length > 0 ? [...ungrouped, ...notGrouped] : []);
}

/** "Remove from groups" in the Remove menu: asks first, or says there is nothing to do. */
function askUngroup() {
  if (pickedInAGroup.value.length === 0) say("No grouped sources selected.");
  else confirmingUngroup.value = true;
}

/**
 * Whether a proposal is a source removal whose source is already gone. The server refuses to
 * accept one (SOURCE_NOT_IN_GRAPH), so it can only be rejected; batch review does that for it.
 */
function removesMissingSource(proposal: ProposalId) {
  const row = proposals.value.find((candidate) => candidate.proposal === proposal);
  return row !== undefined && removalIn(row.change) !== null && row.sourceName === null;
}

/** Whether a proposal adds a link that is already in the graph; accepting it is refused as a conflict. */
function addsExistingLink(proposal: ProposalId) {
  const row = pending.value.find((candidate) => candidate.proposal === proposal);
  if (!row || graph.value === null) return false;
  try {
    const parsed = JSON.parse(row.change) as { operation?: string; source?: string; destination?: string };
    return (
      parsed.operation === "ADD_CONNECTION" &&
      graph.value.connections.some(({ source, destination }) => source === parsed.source && destination === parsed.destination)
    );
  } catch {
    return false;
  }
}

function viewConnection(connection: ConnectionId) {
  selectedId.value = null;
  selectedConnectionId.value = connection;
}



async function acknowledgeProposal(proposal: ProposalId) {
  busy.value = true;
  refusal.value = "";

  try {
    const result = await call(
      "/projects/contributions/acknowledge",
      api.projects.contributions.acknowledge({
        project,
        proposal,
      }),
    );

    if ("failed" in result) {
      refusal.value = result.failed;
    } else {
      await loadHistory();
    }
  } catch {
    refusal.value = "Could not mark the decision as seen.";
  } finally {
    busy.value = false;
  }
}



async function withdrawProposal(proposal: ProposalId) {
  busy.value = true;
  refusal.value = "";
  clearNotice();

  try {
    const result = await call(
      "/projects/contributions/withdraw",
      api.projects.contributions.withdraw({ proposal }),
    );

    if ("failed" in result) {
      refusal.value = result.failed;
    } else {
      showNotice("Proposal withdrawn.");
    }
  } catch {
    refusal.value = "Could not withdraw the proposal.";
  } finally {
    busy.value = false;
  }

  await Promise.all([loadPending(), loadHistory()]);
}


/** The proposed session open as a graph, and who proposed it. Any member can open one; only a reviewer decides it there. */
const previewing = ref<{ proposal: ProposalId; proposerName: string } | null>(null);
async function decidePreviewed(accepted: boolean, reason = "") {
  const open = previewing.value;
  if (open === null) return;
  await decide(open.proposal, accepted, reason);
  previewing.value = null;
}

async function decide(proposal: ProposalId, accepted: boolean, reason = "") {
  busy.value = true;
  refusal.value = "";
  clearNotice();
  const result = accepted
    ? await call("/projects/contributions/accept", api.projects.contributions.accept({ proposal }))
    : await call("/projects/contributions/reject", api.projects.contributions.reject({ proposal, reason }));
  // A conflict on a link that is already there is not "already reviewed": say what it is.
  if (accepted && "failed" in result && addsExistingLink(proposal)) result.failed = "That link is already in the graph. Reject the proposal instead.";
  busy.value = false;
  if ("failed" in result) refusal.value = result.failed;
  else showNotice(accepted ? "Accepted. The graph is updated." : "Rejected.");
  // An accepted removal also takes the source out of its group.
  await Promise.all([
  loadPending(),
  loadHistory(),
  accepted ? loadGraph() : null,
  accepted ? loadGroups() : null,
]);
}

/**
 * Decides a batch of removals: accepts the ones the reviewer kept checked and rejects the rest,
 * each through the same endpoints as one proposal. A removal whose source is already gone is
 * rejected, since there is nothing left to remove.
 */
async function decideBatch(accept: ProposalId[], reject: ProposalId[]) {
  busy.value = true;
  refusal.value = "";
  clearNotice();
  let removed = 0;
  let kept = 0;
  let alreadyReviewed = 0;
  const failures: string[] = [];

  /**
   * Settles one decision. A proposal someone else decided meanwhile (CONFLICT) is counted as
   * already reviewed, and any other refusal is noted; either way the rest of the batch goes on.
   */
  async function settle(path: "/projects/contributions/accept" | "/projects/contributions/reject", answer: object) {
    if ("error" in answer && answer.error === "CONFLICT") {
      alreadyReviewed += 1;
      return false;
    }
    const result = await call(path, Promise.resolve(answer));
    if ("failed" in result) {
      failures.push(result.failed);
      return false;
    }
    return true;
  }
  const rejectAs = async (proposal: ProposalId, reason: string) =>
    settle("/projects/contributions/reject", await api.projects.contributions.reject({ proposal, reason }));

  for (const proposal of accept) {
    // A source gone before the page loaded is rejected straight away. One that went since (another
    // reviewer removed it, say) is refused by the server as NOT_FOUND, and then rejected the same way.
    if (removesMissingSource(proposal)) {
      await rejectAs(proposal, "The source was already removed.");
      continue;
    }
    const answer = await api.projects.contributions.accept({ proposal });
    if ("error" in answer && answer.error === "NOT_FOUND") {
      await rejectAs(proposal, "The source was already removed.");
      continue;
    }
    if (await settle("/projects/contributions/accept", answer)) removed += 1;
  }
  for (const proposal of reject) {
    if (await rejectAs(proposal, "Kept by the reviewer.")) kept += 1;
  }
  busy.value = false;

  const done = [
    removed > 0 ? `removed ${sourcesWord(removed)}` : null,
    kept > 0 ? `kept ${sourcesWord(kept)}` : null,
    alreadyReviewed > 0 ? `${alreadyReviewed} ${alreadyReviewed === 1 ? "was" : "were"} already reviewed` : null,
  ].filter((part) => part !== null);
  const summary = done.length > 0 ? `${done.join(", ").replace(/^./, (first) => first.toUpperCase())}.` : "";
  
if (failures.length > 0) {
  refusal.value =
    `${summary} ${failures.length} could not be decided: ${failures[0]}`.trim();
} else if (summary) {
  showNotice(summary);
}

  await Promise.all([
  loadPending(),
  loadHistory(),
  loadGraph(),
  loadGroups(),
]);
}
</script>

<template>
  <section class="page">
    <header class="heading">
      <div class="title-block">
        <a class="back" href="#/"><Icon name="chevron" :size="14" />All projects</a>
        <div class="project-title-row">
          <h1>{{ graph?.name ?? "Project" }}</h1>

  <nav class="project-tabs segmented" aria-label="Project sections">
    <button
      type="button"
      :class="{ active: projectView === 'graph' }"
      :aria-current="projectView === 'graph' ? 'page' : undefined"
      @click="projectView = 'graph'"
    >
      Research graph
    </button>

    <button
      type="button"
      :class="{ active: projectView === 'contributions' }"
      :aria-current="projectView === 'contributions' ? 'page' : undefined"
      @click="projectView = 'contributions'"
    >
      Contributions
      
<span
  v-if="notificationCount > 0"
  class="count-badge"
  aria-label="Notifications requiring attention"
>
  {{ notificationCount }}
</span>

    </button>
  </nav>
</div>

      </div>
      <div v-if="graph" class="tools">
        <p class="counts">
          {{ graph.sources.length }} {{ graph.sources.length === 1 ? "source" : "sources" }} ·
          {{ graph.connections.length }} {{ graph.connections.length === 1 ? "connection" : "connections" }}
        </p>
        <button v-if="canSuggest && ungrouped > 0" type="button" class="button small" @click="((groupRefusal = ''), (showSuggest = true))">Suggest groups</button>
        <button type="button" class="button small" @click="showGroups = true">Groups<span class="tool-count">{{ groups.length }}</span></button>
        <button v-if="people" type="button" class="button small" @click="showPeople = true">
          People<span class="tool-count">{{ people.members.length }}</span>
        </button>
        <ProjectSessions :project="project" @changed="sessionReviewed" />
      </div>
    </header>

    <p v-if="loadRefusal" class="banner danger" role="alert">{{ loadRefusal }}</p>
    <p v-else-if="graph === null" class="quiet">Loading the graph…</p>

    <div v-else-if="projectView === 'graph'" class="frame">
      <div class="workspace">
        <div v-if="graph.sources.length === 0" class="empty">
          <h2>No sources yet</h2>
          <p>Record a browsing session with the GrabbitHole extension and save it into this project. Then open it from Saved sessions and propose it. Once it's accepted, the pages you visited and the links you followed will show up here.</p>
        </div>
        <div v-else class="drawing">
          <GraphCanvas
            ref="canvas"
            :graph="graph"
            :contributor-filter="contributorFilter"
            :selected="selectedId"
            :selected-connection="selectedConnectionId"
            :groups="groupStyles"
            :group-of="groupOf"
            :mode="mode"
            :selecting="selecting"
            :picked="picked"
            @select="choosingConnectionDestination ? chooseConnectionDestination($event) : selectSource($event)"
            @select-connection="selectConnection"
            @switch="switchView"
            @toggle="togglePick"
            @propose-removal="askRemoval"
            @rename-group="askRenameGroup"
            @select-group="selectGroup"
            @delete-group="askDeleteGroup"
          />

<div
  v-if="choosingConnectionDestination"
  class="connect-hint"
  role="status"
>
  <span>
    Choose another source on the graph to connect to.
  </span>
  <button
    type="button"
    class="button small"
    @click="cancelConnectTo"
  >
    Cancel
  </button>
</div>

          <SourceSearch v-if="!selecting" :sources="graph.sources" :group-of="groupOf" @choose="focusSearched" />
          <div v-if="selecting" class="selection" role="toolbar" aria-label="Selected sources">
            <span class="count" aria-live="polite">{{ picked.size }} selected</span>
            <button type="button" class="button ghost small" :disabled="picked.size === graph.sources.length" @click="pickAll">Select all</button>
            <button type="button" class="button ghost small" :disabled="picked.size === 0" @click="clearPicks">Clear</button>
            <template v-if="picked.size > 0">
              <span class="divider" aria-hidden="true"></span>
              <ToolbarDropdown text="Assign to group" label="Assign the selected sources to a group" :disabled="busy">
                <button type="button" role="menuitem" @click="newGroupForPicked">
                  <span class="icon"><Icon name="plus" :size="16" /></span><span class="label">Create new group…</span>
                </button>
                <hr v-if="groupStyles.length" aria-hidden="true" />
                <button v-for="row in groupStyles" :key="row.group" type="button" role="menuitem" @click="assignPicked(row.group, row.name)">
                  <span class="icon"><span class="dot" :style="{ background: row.color }"></span></span><span class="label">{{ row.name }}</span>
                </button>
              </ToolbarDropdown>
              <ToolbarDropdown text="Remove" label="Remove the selected sources" :disabled="busy">
                <button type="button" role="menuitem" @click="askUngroup">
                  <span class="icon"><Icon name="folderMinus" :size="16" /></span><span class="label">Remove from groups</span>
                </button>
                <hr aria-hidden="true" />
                <button type="button" role="menuitem" class="danger" @click="askRemoval(...pickedSources.map(({ source }) => source))">
                  <span class="icon"><Icon name="trash" :size="16" /></span><span class="label">Propose removal from graph</span>
                </button>
              </ToolbarDropdown>

            
           


              <button type="button" class="icon-button copy" title="Copy URLs" aria-label="Copy URLs" @click="copyPicked"><Icon name="copy" :size="16" /></button>
            </template>
            <span class="divider" aria-hidden="true"></span>
            <button type="button" class="button primary small done" @click="stopSelecting">Done</button>
          </div>
          

<Transition name="connection-toast">
  <div
    v-if="choosingConnectionDestination && selectionStatus"
    class="connection-toast"
    :class="{ failed: selectionStatus.failed }"
    role="status"
  >
   
    <span>{{ selectionStatus.text }}</span>
  </div>
</Transition>

<p
  v-if="selecting && selectionStatus"
  class="selection-status"
  :class="{ failed: selectionStatus.failed }"
  role="status"
>
  {{ selectionStatus.text }}
</p>



<div class="graph-controls">
<div
  v-if="people && people.members.length > 1"
  class="contributor-filter"
>
  <label for="contributor-filter">
    Filter by contributor
  </label>

  <div class="contributor-select">
    <select
      id="contributor-filter"
      v-model="contributorFilter"
    >
      <option :value="null">All contributors</option>

      <option
        v-for="member in people.members"
        :key="member.user"
        :value="member.user"
      >
        {{ member.username }}
      </option>
    </select>

    <span class="contributor-chevron" aria-hidden="true"></span>
  </div>
</div>
<div class="views segmented" role="group" aria-label="View">
            <button type="button" :class="{ on: mode === 'group' }" :aria-pressed="mode === 'group'" @click="mode = 'group'">By group</button>
            <button type="button" :class="{ on: mode === 'path' }" :aria-pressed="mode === 'path'" @click="mode = 'path'">By path</button>
          </div>
</div>
          <div class="corner">
          <button
            type="button"
            class="select-mode"
            :class="{ on: selecting }"
            :aria-pressed="selecting"
            :title="selecting ? 'Stop selecting' : 'Select several sources'"
            @click="selecting ? stopSelecting() : startSelecting()"
          >
            <Icon name="select" :size="16" />{{ selecting ? "Selecting" : "Select" }}
          </button>
          <div class="controls">
            <button type="button" aria-label="Zoom out" @click="canvas?.zoom(0.8)">−</button>
            <button type="button" aria-label="Zoom in" @click="canvas?.zoom(1.25)">+</button>
            <button type="button" class="wide" @click="canvas?.fit()">Fit</button>
          </div>
          </div>
          <p v-if="selecting" class="hint">
            <span>Click sources to select them. Drag to move around. Esc to finish.</span>
          </p>
          <p v-else class="hint">
            <span><i class="start"></i>Where a session started</span>
            <span><i class="line"></i>Led to</span>
            <span v-if="noted"><i class="dot"></i>Has a note</span>
            <template v-if="mode === 'path'">
              <span v-for="row in groupStyles" :key="row.group" class="topic" :style="{ color: row.ink }"><i class="dot" :style="{ background: row.color }"></i>{{ row.name }}</span>
            </template>
            <span v-else-if="groupStyles.length && selected === null">Click a source to see its links to other groups</span>
          </p>
        </div>
        <SourcePanel
          v-if="selected && selectedConnection === null"
          :graph="graph"
          :source="selected"
          :busy="busy"
          :groups="groupStyles"
          :group="groupOf.get(selected.source) ?? null"
          :mode="mode"
          :current-user="myId"
          @switch-view="switchView()"
          @set-group="setGroup"
          @new-group="newGroupForSelected"
          @select="selectSource"
          @close="selectedId = null"
          @propose-note="proposeNote"
          @propose-note-removal="proposeNoteRemoval"
          @propose-removal="proposeRemoval"
          @propose-note-edit="proposeNoteEdit"
          @view-connection="viewConnection"
          @connect-to="startConnectTo"
        />


<ConnectionPanel
  v-if="selectedConnection"
  :graph="graph"
  :connection="selectedConnection"
  :busy="busy"
  :current-user="myId"
  @close="selectedConnectionId = null"
  @select-source="selectSource"
  @propose-note="proposeConnectionNote"
  @propose-note-edit="proposeNoteEdit"
  @propose-note-removal="proposeNoteRemoval"
  @propose-removal="proposeConnectionRemoval"
/>

      </div>
      
<p
  v-if="groupRefusal && !showGroups && !showSuggest && renamingGroup === null"
  class="bar failed"
  role="alert"
>
  {{ groupRefusal }}
</p>


<div v-else-if="refusal" class="bar failed" role="alert">
  <span>{{ refusal }}</span>

  <button
    type="button"
    class="icon-button dismiss-message"
    aria-label="Dismiss error"
    @click="refusal = ''"
  >
    <Icon name="close" :size="14" />
  </button>
</div>


<div v-else-if="notice" class="bar" role="status">
  <span>{{ notice }}</span>

  <button
    v-if="notice.startsWith('Proposal submitted')"
    type="button"
    class="text-button contribution-link"
    @click="
      projectView = 'contributions';
      contributionSection = 'mine';
    "
  >
    View my contributions →
  </button>
</div>


</div>

<!-- Dedicated Contributions view -->

<div v-else class="contributions-page">
  <nav class="contribution-tabs tabs" aria-label="Contribution sections">
    <button
      type="button"
      :class="{ active: contributionSection === 'mine' }"
      :aria-pressed="contributionSection === 'mine'"
      @click="contributionSection = 'mine'"
    >
      My contributions

      <span v-if="unreadDecisions > 0" class="count-badge">
  {{ unreadDecisions }}
</span>
    </button>

    <button
      v-if="canReview"
      type="button"
      :class="{ active: contributionSection === 'review' }"
      :aria-pressed="contributionSection === 'review'"
      @click="contributionSection = 'review'"
    >
      Review contributions 

      <span v-if="pendingReviews > 0" class="count-badge">
  {{ pendingReviews }}
</span>
    </button>
  </nav>

  <p v-if="refusal" class="banner danger" role="alert">
    {{ refusal }}
  </p>

  <p v-else-if="notice" class="banner" role="status">
    {{ notice }}
  </p>

  <template v-if="contributionSection === 'mine' || !canReview">
    <p class="contributions-intro">
      Track the proposals you've submitted and see reviewer feedback.
    </p>

    <ContributionHistory
      v-if="graph"
      mode="mine"
      :graph="graph"
      :proposals="history"
      :members="people?.members ?? []"
      :current-user="myId"
      :busy="busy"
      :loading="historyLoading"
      :error="historyError"
      @withdraw="withdrawProposal"
      @acknowledge="acknowledgeProposal"
      @preview="(proposal, proposerName) => (previewing = { proposal, proposerName })"
    />
  </template>

  <template v-else>
    <div class="review-tabs segmented" role="group" aria-label="Review sections">
      <button
        type="button"
        :class="{ active: reviewSection === 'pending' }"
        :aria-pressed="reviewSection === 'pending'"
        @click="reviewSection = 'pending'"
      >
        Pending review
        <span v-if="proposals.length" class="count-badge">
          {{ proposals.length }}
        </span>
      </button>

      <button
        type="button"
        :class="{ active: reviewSection === 'history' }"
        :aria-pressed="reviewSection === 'history'"
        @click="reviewSection = 'history'"
      >
        Review history
      </button>
    </div>

    <template v-if="reviewSection === 'pending'">
      <ProposalList
        v-if="proposals.length"
        :proposals="proposals"
        :can-review="canReview"
        :busy="busy"
        :refusal="refusal"
        @accept="decide($event, true)"
        @reject="(proposal, reason) => decide(proposal, false, reason)"
        @decide-batch="decideBatch"
        @preview="(row) => (previewing = { proposal: row.proposal, proposerName: row.proposerName })"
      />

      <p v-else class="quiet">
        No proposals are waiting for review.
      </p>
    </template>

    <ContributionHistory
      v-else-if="graph"
      mode="review-history"
      :graph="graph"
      :proposals="history"
      :members="people?.members ?? []"
      :current-user="myId"
      :busy="busy"
      :loading="historyLoading"
      :error="historyError"
      @withdraw="withdrawProposal"
    />
  </template>
</div>


<SessionPreview
  v-if="previewing"
  :key="previewing.proposal"
  :proposal="previewing.proposal"
  :proposer-name="previewing.proposerName"
  :can-review="canReview"
  :busy="busy"
  @close="previewing = null"
  @accept="decidePreviewed(true)"
  @reject="(reason) => decidePreviewed(false, reason)"
/>

<GroupsDialog

      v-if="showGroups && graph"
      :name="graph.name"
      :groups="groupStyles"
      :busy="busy"
      :refusal="groupRefusal"
      :assigning="assigningNewGroup ? picked.size : undefined"
      @create="createFromGroupsDialog"
      @rename="renameGroup"
      @remove="askDeleteGroup"
      @close="closeGroupsDialog"
    />
    <SuggestDialog
      v-if="showSuggest && graph"
      :project="project"
      :name="graph.name"
      :applying="busy"
      :refusal="groupRefusal"
      @apply="applySuggestions"
      @close="((showSuggest = false), (groupRefusal = ''))"
    />
    <RenameGroupDialog
      v-if="groupNamed(renamingGroup)"
      :name="groupNamed(renamingGroup)!.name"
      :busy="busy"
      :refusal="groupRefusal"
      @rename="confirmRenameGroup"
      @close="closeRenameGroup"
    />
    <DeleteGroupDialog
      v-if="groupNamed(deletingGroup)"
      :name="groupNamed(deletingGroup)!.name"
      :count="groupNamed(deletingGroup)!.count"
      :busy="busy"
      @confirm="confirmDeleteGroup"
      @close="deletingGroup = null"
    />
    <RemoveFromGroupsDialog
      v-if="confirmingUngroup"
      :groups="ungroupSummary"
      :busy="busy"
      @confirm="confirmUngroup"
      @close="confirmingUngroup = false"
    />
    <RemoveSourceDialog
      v-if="removingSources.length && graph"
      :graph="graph"
      :sources="removingSources"
      :group="removingSources.length === 1 ? (groupOf.get(removingSources[0]!.source)?.name ?? null) : null"
      :already-proposed="removalsPending"
      :busy="busy"
      @confirm="confirmRemoval"
      @close="removing = []"
    />
    <PeopleDialog
      v-if="showPeople && people && graph"
      :project="project"
      :name="graph.name"
      :owner="people.owner"
      :members="people.members"
      :reviewers="people.reviewers"
      :is-owner="isOwner"
      @changed="loadPeople"
      @close="showPeople = false"
    />
  </section>


<Dialog
  v-if="connecting"
  title="Propose connection"
  subtitle="Confirm which source leads to the other."
  @close="backToChoosingDestination"
>
  <div class="connection-form">
    
<div class="connection-direction">
  <div class="connection-endpoint">
    <span class="endpoint-label">FROM</span>
    <strong>
      {{ titleOf(graph?.sources.find(
        row => row.source === connectionFrom
      ) ?? "") }}
    </strong>
  </div>

  <span class="direction-arrow" aria-hidden="true">→</span>

  <div class="connection-endpoint">
    <span class="endpoint-label">TO</span>
    <strong>
      {{ titleOf(graph?.sources.find(
        row => row.source === connectionTo
      ) ?? "") }}
    </strong>
  </div>
</div>


    <p class="quiet">
      The connection will appear after a reviewer approves it.
    </p>

    <div class="actions">
      

      <button
        type="button"
        class="button primary"
        :disabled="
          busy ||
          connectionFrom === null ||
          connectionTo === null ||
          connectionFrom === connectionTo
        "
        @click="confirmConnection"
      >
        Submit proposal
      </button>
    </div>
  </div>
</Dialog>


</template>



<style scoped>
.page {
  max-width: 1232px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  height: calc(100vh - 52px - var(--space-6) - var(--space-6));
  min-height: 480px;
}
.heading {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--space-3) var(--space-4);
}
.title-block {
  min-width: 0;
}
.back {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  margin-left: -3px;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
  text-decoration: none;
}
.back svg {
  rotate: 90deg;
}
.back:hover {
  color: var(--color-text);
}
.project-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-5);
  margin-top: 6px;
}
h1 {
  overflow-wrap: anywhere;
}
.tools {
  flex: none;
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
.tool-count {
  margin-left: 2px;
  color: var(--color-text-subtle);
  font-variant-numeric: tabular-nums;
}
.counts {
  margin-right: var(--space-2);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
}
.quiet {
  color: var(--color-text-muted);
}
.frame {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: var(--shadow-card);
  overflow: hidden;
}
.workspace {
  flex: 1;
  min-height: 0;
  display: flex;
}
/* The canvas: white, with a dot grid faint enough to stay behind the graph. */
.drawing {
  --graph-bg: var(--color-graph-bg);
  position: relative;
  flex: 1;
  min-width: 0;
  display: flex;
  background-color: var(--color-graph-bg);
  background-image: radial-gradient(var(--color-graph-dot) 1px, transparent 1.2px);
  background-size: 20px 20px;
  background-position: 10px 10px;
  /* The search sizes itself to the drawing's width (see SourceSearch.vue). */
  container-type: inline-size;
}
.views {


  background: var(--color-surface-muted);
}
/* The bottom right corner: the selection mode switch, then zoom. */
.corner {
  position: absolute;
  right: var(--space-3);
  bottom: var(--space-3);
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
.select-mode {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: var(--control-md);
  padding: 0 10px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  box-shadow: var(--shadow-card);
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  color: var(--color-text-muted);
}
.select-mode:hover {
  color: var(--color-text);
  border-color: var(--color-border-strong);
}
.select-mode.on,
.select-mode.on:hover {
  border-color: var(--color-accent-line);
  background: var(--color-accent-soft);
  color: var(--color-accent-strong);
}
/* The toolbar for the picked sources, top left of the drawing while selection mode is on. */
.selection {
  position: absolute;
  top: var(--space-3);
  left: var(--space-3);
  z-index: 12;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1);
  width: max-content;
  max-width: calc(100% - 220px);
  padding: 4px 4px 4px 12px;
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: var(--shadow-popover);
  font-size: var(--text-sm);
}
.selection .count {
  margin-right: var(--space-1);
  font-weight: var(--weight-semibold);
  color: var(--color-accent-strong);
  font-variant-numeric: tabular-nums;
}
.selection .copy {
  width: var(--control-sm);
  height: var(--control-sm);
}
.selection .divider {
  align-self: stretch;
  width: 1px;
  margin: 4px var(--space-1);
  background: var(--color-line);
}
.selection-status {
  position: absolute;
  top: 60px;
  left: var(--space-3);
  z-index: 12;
  margin: 0;
  padding: 6px 10px;
  border-radius: var(--radius-md);
  background: var(--color-text);
  color: var(--color-surface);
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  box-shadow: var(--shadow-popover);
}
.selection-status.failed {
  background: var(--color-danger);
}
.controls {
  display: flex;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  box-shadow: var(--shadow-card);
  overflow: hidden;
}
.controls button {
  min-width: 30px;
  height: 30px;
  padding: 0 9px;
  border: 0;
  border-left: 1px solid var(--color-line);
  background: none;
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  color: var(--color-text-muted);
}
.controls button:first-child {
  border-left: 0;
}
.controls button:hover {
  color: var(--color-text);
  background: var(--color-surface-muted);
}
.controls button:focus-visible {
  outline-offset: -2px;
}
.hint {
  position: absolute;
  bottom: var(--space-3);
  left: var(--space-4);
  right: 230px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px var(--space-4);
  margin: 0;
  font-size: var(--text-xs);
  color: var(--color-text-muted);
  pointer-events: none;
}
.hint span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.hint .start {
  width: 20px;
  height: 12px;
  border-radius: 4px;
  background: var(--color-text);
}
.hint .line {
  width: 20px;
  border-top: 1.5px solid var(--color-link);
}
.hint .topic {
  font-weight: var(--weight-medium);
}
.hint .dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--color-text-muted);
}
.empty {
  margin: auto;
  max-width: 420px;
  padding: var(--space-6);
  text-align: center;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}
.empty h2 {
  margin-bottom: var(--space-2);
  font-size: var(--text-lg);
  color: var(--color-text);
}
/* A message along the foot of the graph: a notice, or a refusal (`failed`). */
.bar {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-height: 40px;
  padding: 4px 8px 4px var(--space-4);
  border-top: 1px solid var(--color-border);
  background: var(--color-surface);
  font-size: var(--text-sm);
  color: var(--color-text);
}
.bar.failed {
  border-top-color: #f1cfcc;
  background: var(--color-danger-soft);
  color: var(--color-danger-strong);
}
.dismiss-message {
  margin-left: auto;
  width: var(--control-sm);
  height: var(--control-sm);
  color: inherit;
}
.bar.failed .dismiss-message:hover {
  background: rgba(194, 65, 59, 0.1);
  color: inherit;
}
.contribution-link {
  font-size: var(--text-sm);
}
.connection-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}
.connection-form .quiet {
  font-size: var(--text-sm);
}
.connection-form .actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-2);
  margin-top: var(--space-1);
}
.contributions-page {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: 0 var(--space-6) var(--space-6);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: var(--shadow-card);
}
.contribution-tabs {
  position: sticky;
  top: 0;
  z-index: 2;
  margin: 0 calc(-1 * var(--space-6));
  padding: 0 var(--space-6);
  background: var(--color-surface);
}
.contributions-intro {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}
.review-tabs {
  align-self: flex-start;
}


.count-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  margin-left: 6px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--color-danger);
  color: white;
  font-size: 11px;
  font-weight: var(--weight-semibold);
  line-height: 1;
  font-variant-numeric: tabular-nums;
}


.connect-hint {
  position: absolute;
  top: 64px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 10;

  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-3);

  padding: 10px 14px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  box-shadow: 0 4px 12px rgb(0 0 0 / 0.05);
  font-size: var(--text-sm);
  white-space: nowrap;
}



@media (max-width: 800px) {
  .page {
    height: auto;
  }
  .heading {
    flex-direction: column;
    align-items: flex-start;
  }
  .tools {
    flex-wrap: wrap;
  }
  .workspace {
    flex-direction: column;
  }
  .drawing {
    flex: none;
    height: 440px;
  }
  .contributions-page {
    padding: 0 var(--space-4) var(--space-4);
  }
  .contribution-tabs {
    margin: 0 calc(-1 * var(--space-4));
    padding: 0 var(--space-4);
  }
}
/* A phone: the legend leaves the canvas and sits in a strip under it, so it never covers a source. */
@media (max-width: 600px) {
  .drawing {
    height: 480px;
    padding-bottom: 56px;
  }
  .hint {
    right: var(--space-3);
    bottom: 0;
    left: 0;
    min-height: 56px;
    padding: 0 var(--space-3);
    gap: 2px var(--space-3);
    border-top: 1px solid var(--color-line);
    background: var(--color-surface);
  }
  .corner {
    bottom: 68px;
  }
}


.connection-direction {
  display: flex;
  align-items: center;
  gap: 16px;
}

.connection-endpoint {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.endpoint-label {
  color: var(--color-text-muted);
  font-size: var(--text-xs);
  font-weight: var(--weight-semibold);
}

.connection-endpoint strong {
  overflow-wrap: anywhere;
}

.direction-arrow {
  color: var(--color-text-muted);
  font-size: 24px;
}


.connection-toast {
  position: absolute;
  top: 116px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 30;

  display: flex;
  align-items: center;
  gap: 8px;

  max-width: min(420px, calc(100% - 32px));
  padding: 10px 14px;

  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);

  box-shadow: 0 4px 16px rgb(0 0 0 / 0.08);
  font-size: var(--text-sm);
  pointer-events: none;
}

.connection-toast.failed {
  border-color: #f1c6c2;
  background: #fff6f5;
  color: #a83a34;
}

.connection-toast-enter-active,
.connection-toast-leave-active {
  transition: opacity 0.4s ease;
}

.connection-toast-enter-from,
.connection-toast-leave-to {
  opacity: 0;
}


.contributor-filter {


  z-index: 10;

  display: flex;
  align-items: center;
  gap: 10px;

  box-sizing: border-box;
  padding-right: 16px;
}

.contributor-filter label {
  display: flex;
  align-items: center;
  height: 100%;
  margin: 0;
  line-height: 1;
  color: var(--color-text-muted);
  font-size: var(--text-sm);
  white-space: nowrap;
}

.contributor-select {
  position: relative;
  display: flex;
  align-items: center;
  width: 160px;
  height: 36px;
}

.contributor-select select {
  width: 100%;
  height: 36px;
  box-sizing: border-box;
  padding: 0 34px 0 12px;
  appearance: none;
  -webkit-appearance: none;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-sm);
  line-height: normal;
  cursor: pointer;
}

.contributor-filter::after {
  content: "";
  position: absolute;
  right: 0;
  top: 50%;
  width: 1px;
  height: 24px;
  background: var(--color-border);
  transform: translateY(-50%);
}

.contributor-chevron {
  position: absolute;
  right: 14px;
  top: 50%;
  width: 8px;
  height: 8px;

  border-right: 1.5px solid var(--color-text-muted);
  border-bottom: 1.5px solid var(--color-text-muted);

  transform: translateY(-70%) rotate(45deg);
  pointer-events: none;
}



@media (prefers-reduced-motion: reduce) {
  .connection-toast-enter-active,
  .connection-toast-leave-active {
    transition: none;
  }
}



/* Align contributor filtering and graph view controls together. */
.graph-controls {
  position: absolute;
  top: var(--space-3);
  right: var(--space-3);
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 16px;
}

.graph-controls .contributor-filter {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-right: 16px;
  border-right: none;
}

.graph-controls .contributor-filter::after {
  content: "";
  position: static;
  display: block;
  width: 1px;
  height: 24px;
  margin-left: 6px;
  background: var(--color-border);
  transform: none;
}

.graph-controls .views {
  position: static;
  display: flex;
  align-items: center;
  background: var(--color-surface-muted);
}

</style>
