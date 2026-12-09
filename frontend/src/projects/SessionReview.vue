<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { call } from "../api/call.ts";
import { api } from "../api/client.ts";
import GraphCanvas from "../graph/GraphCanvas.vue";
import { shortName } from "../graph/labels.ts";
import type { Connection, GroupStyle, Project, ProjectId, ResearchGraph, Source, SourceId } from "../graph/types.ts";
import type { GrabbitHoleWireHttp } from "../../../generated/wire.ts";
import Dialog from "../reusable/ui/Dialog.vue";
import Icon from "../reusable/ui/Icon.vue";
import { projectLink } from "../router.ts";

type BrowsingSession = GrabbitHoleWireHttp["/sessions/graph"]["input"]["browsingSession"];
type SessionRow = GrabbitHoleWireHttp["/sessions/list"]["output"]["sessions"][number];
type ConnectionId = Connection["connection"];

/**
 * One saved browsing session, reviewed on its own before it reaches a project. Its graph is drawn
 * by the same canvas as a project's, along the paths taken. Clicking a page shows where it came
 * from and where it leads: a connection can be removed, a new one added by clicking "Connect to…"
 * and then the other page, and the page itself removed, and notes can be written on it. Clicking a
 * connection, in the graph or beside a page, shows its two pages and lets a note be written on it,
 * saying why one page led to the other. These edits
 * change only the session's own graph, and its notes go with it when it is proposed. When it looks right, it is proposed to one of the user's projects, or to a new one.
 */
/** `project`, when given, is the project the session was saved into: it is proposed there only. */
const props = defineProps<{ session: string; project?: string }>();
const emit = defineEmits<{ close: [] }>();
const browsingSession = props.session as BrowsingSession;

const graph = ref<ResearchGraph | null>(null);
const info = ref<SessionRow | null>(null);
const projects = ref<Project[]>([]);
const refusal = ref("");
const busy = ref(false);

async function loadGraph() {
  const result = await call("/sessions/graph", api.sessions.graph({ browsingSession }));
  if ("failed" in result) refusal.value = result.failed;
  else graph.value = result.graph;
}
onMounted(async () => {
  const [, listed, mine] = await Promise.all([
    loadGraph(),
    call("/sessions/list", api.sessions.list({})),
    call("/projects/mine", api.projects.mine({})),
  ]);
  if (!("failed" in listed)) info.value = listed.sessions.find((row) => row.browsingSession === browsingSession) ?? null;
  if (!("failed" in mine)) projects.value = [...mine.projects].sort((a, b) => a.name.localeCompare(b.name));
  target.value = (props.project as ProjectId | undefined) ?? projects.value[0]?.project ?? NEW;
});

const title = computed(() => info.value?.name || "Untitled session");
const recording = computed(() => info.value?.status === "ACTIVE");

// The canvas's group view and its menu are for projects; a session is shown along its paths only.
const noGroups: GroupStyle[] = [];
const noGroupOf = new Map<SourceId, GroupStyle>();
const nonePicked = new Set<SourceId>();

/** Runs one edit of the session's graph, then reads the graph again to show it. */
async function edit(task: () => Promise<{ failed: string } | object>) {
  if (busy.value) return;
  busy.value = true;
  refusal.value = "";
  const result = await task();
  if ("failed" in result) refusal.value = result.failed;
  await loadGraph();
  busy.value = false;
}

// The page clicked in the graph, and the panel about it.
const selectedId = ref<SourceId | null>(null);
const sourceById = computed(() => new Map(graph.value?.sources.map((source) => [source.source, source]) ?? []));
const selected = computed(() => (selectedId.value === null ? null : (sourceById.value.get(selectedId.value) ?? null)));
const nameOf = (source: Source | undefined) => (source ? shortName(source, 48) : "a removed page");
const cameFrom = computed(() => graph.value?.connections.filter(({ destination }) => destination === selectedId.value) ?? []);
const leadsTo = computed(() => graph.value?.connections.filter(({ source }) => source === selectedId.value) ?? []);

/*
 * Connecting: "Connect to…" remembers the selected page, and the next page clicked in the graph
 * becomes the other end. Clicking the same page, or Cancel, stops without connecting.
 */
const connectingFrom = ref<Source | null>(null);
function onSelect(source: SourceId | null) {
  const from = connectingFrom.value;
  if (from && source !== null) {
    connectingFrom.value = null;
    const to = sourceById.value.get(source);
    if (to && to.source !== from.source) {
      void edit(() =>
        call("/sessions/add-connection", api.sessions["add-connection"]({ browsingSession, sourceUrl: from.url, url: to.url })),
      );
    }
    selectedId.value = from.source;
    return;
  }
  selectedId.value = source;
  selectedConnectionId.value = null;
}

/** The connection clicked in the graph or beside a page, shown in the panel instead of a page. */
const selectedConnectionId = ref<ConnectionId | null>(null);
const selectedConnection = computed(
  () => graph.value?.connections.find(({ connection }) => connection === selectedConnectionId.value) ?? null,
);
function selectConnection(connection: ConnectionId) {
  connectingFrom.value = null;
  selectedConnectionId.value = selectedConnectionId.value === connection ? null : connection;
  if (selectedConnectionId.value !== null) selectedId.value = null;
}
/** Back from a connection to one of its pages. */
function showPage(source: SourceId) {
  selectedConnectionId.value = null;
  selectedId.value = source;
}

function removeConnection(connection: ConnectionId) {
  if (selectedConnectionId.value === connection) selectedConnectionId.value = null;
  void edit(() => call("/sessions/remove-connection", api.sessions["remove-connection"]({ browsingSession, connection })));
}

/**
 * Renaming the selected page, for one whose own title says nothing (a PDF named by its file, say).
 * The new title goes with the session when it is proposed.
 */
const renaming = ref(false);
/** Puts the cursor in the title field when it appears, with the old title selected. */
const vFocus = {
  mounted(field: HTMLInputElement) {
    field.focus();
    field.select();
  },
};
const titleDraft = ref("");
function startRenaming(source: Source) {
  titleDraft.value = source.title.trim() || shortName(source, 200);
  renaming.value = true;
}
function rename(source: Source) {
  const title = titleDraft.value.trim();
  renaming.value = false;
  if (title === "" || title === source.title) return;
  void edit(() => call("/sessions/title", api.sessions.title({ browsingSession, url: source.url, title })));
}
// A half-typed title belongs to the page it was typed for.
watch(selectedId, () => {
  renaming.value = false;
});

/** The note being written on the selected page. Merging the session brings its notes into the project. */
const noteDraft = ref("");
function addNote(source: Source) {
  const text = noteDraft.value.trim();
  if (text === "") return;
  noteDraft.value = "";
  void edit(() => call("/sessions/add-note", api.sessions["add-note"]({ browsingSession, url: source.url, text })));
}

/** The note being written on the selected connection. Merging the session brings it into the project too. */
const connectionNoteDraft = ref("");
function addConnectionNote(connection: ConnectionId) {
  const text = connectionNoteDraft.value.trim();
  if (text === "") return;
  connectionNoteDraft.value = "";
  void edit(() =>
    call("/sessions/add-connection-note", api.sessions["add-connection-note"]({ browsingSession, connection, text })),
  );
}

function removePage(source: Source) {
  if (!window.confirm(`Remove “${nameOf(source)}” from this session? Its connections go too.`)) return;
  selectedId.value = null;
  void edit(() => call("/sessions/remove-page", api.sessions["remove-page"]({ browsingSession, url: source.url })));
}

/*
 * Proposing. When the user is a project's only member, nobody else could review the proposal, so
 * it is accepted at once and the session is merged; this includes a project created here. In a
 * project with other members, its reviewers decide.
 */
const NEW = "new";
const target = ref<ProjectId | typeof NEW>(NEW);

/** Whether the user is the project's only member. */
async function isSolo(project: ProjectId): Promise<boolean> {
  const result = await call("/projects/members", api.projects.members({ project }));
  return !("failed" in result) && result.members.length === 1;
}
const newName = ref("");
const proposed = ref<{ project: ProjectId; name: string; merged: boolean } | null>(null);
const savedInto = computed(() => (props.project ? (projects.value.find((row) => row.project === props.project) ?? null) : null));
const canPropose = computed(
  () => !busy.value && !recording.value && (graph.value?.sources.length ?? 0) > 0 && (target.value !== NEW || newName.value.trim() !== ""),
);

async function propose() {
  if (!canPropose.value || !graph.value) return;
  busy.value = true;
  refusal.value = "";
  try {
    let project: ProjectId;
    let name: string;
    const creating = target.value === NEW;
    if (creating) {
      name = newName.value.trim();
      const created = await call("/projects/create", api.projects.create({ name }));
      if ("failed" in created) return void (refusal.value = created.failed);
      project = created.project;
    } else {
      project = target.value as ProjectId;
      name = projects.value.find((row) => row.project === project)?.name ?? "the project";
    }
    const submitted = await call("/projects/contributions/submit", api.projects.contributions.submit({ project, other: graph.value.graph }));
    if ("failed" in submitted) return void (refusal.value = submitted.failed);
    const solo = creating || (await isSolo(project));
    if (solo) {
      const accepted = await call("/projects/contributions/accept", api.projects.contributions.accept({ proposal: submitted.proposal }));
      if ("failed" in accepted) {
        // The proposal stands; the user can still accept it on the project's page.
        proposed.value = { project, name, merged: false };
        return void (refusal.value = accepted.failed);
      }
    }
    proposed.value = { project, name, merged: solo };
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Dialog class="review" :title="title" :subtitle="recording ? 'Still recording' : 'Saved session'" @close="emit('close')">
    <p v-if="refusal" class="refusal" role="alert">{{ refusal }}</p>
    <p v-if="graph === null && !refusal" class="quiet">Loading the session…</p>

    <div v-else-if="graph" class="layout">
      <div class="drawing" @contextmenu.capture.prevent.stop>
        <p v-if="graph.sources.length === 0" class="quiet empty">This session has no pages.</p>
        <GraphCanvas
          :contributor-filter="null"
          v-else
          :graph="graph"
          :selected="selectedId"
          :selected-connection="selectedConnectionId"
          :groups="noGroups"
          :group-of="noGroupOf"
          mode="path"
          :selecting="false"
          :picked="nonePicked"
          @select="onSelect"
          @select-connection="selectConnection"
        />
        <p v-if="connectingFrom" class="connecting" role="status">
          Click the page to connect “{{ nameOf(connectingFrom) }}” to.
          <button type="button" class="text-button" @click="connectingFrom = null">Cancel</button>
        </p>
      </div>

      <aside class="panel" aria-label="Selected page">
        <template v-if="selected">
          <form v-if="renaming" class="rename" @submit.prevent="rename(selected)">
            <input v-model="titleDraft" v-focus type="text" maxlength="300" aria-label="Page title" @keydown.esc.stop.prevent="renaming = false" />
            <button type="submit" class="button outline" :disabled="busy || titleDraft.trim() === ''">Save</button>
            <button type="button" class="text-button" @click="renaming = false">Cancel</button>
          </form>
          <div v-else class="page-heading">
            <h3 class="page-name">{{ shortName(selected, 120) }}</h3>
            <button type="button" class="icon-button" :disabled="busy" aria-label="Rename this page" title="Rename this page" @click="startRenaming(selected)">
              <Icon name="pencil" :size="14" />
            </button>
          </div>
          <a class="url" :href="selected.url" target="_blank" rel="noopener">{{ selected.url }}</a>

          <h4>Came from</h4>
          <p v-if="cameFrom.length === 0" class="quiet">Nothing; this page was opened directly.</p>
          <ul v-else class="links">
            <li v-for="row in cameFrom" :key="row.connection">
              <span>{{ nameOf(sourceById.get(row.source)) }}<small v-if="row.notes.length > 0" class="note-count"> · {{ row.notes.length === 1 ? "1 note" : `${row.notes.length} notes` }}</small></span>
              <button type="button" class="icon-button" :disabled="busy" aria-label="Write a note on this connection" title="Write a note on this connection" @click="selectConnection(row.connection)">
                <Icon name="pencil" :size="14" />
              </button>
              <button type="button" class="icon-button" :disabled="busy" aria-label="Remove this connection" title="Remove this connection" @click="removeConnection(row.connection)">
                <Icon name="close" :size="14" />
              </button>
            </li>
          </ul>

          <h4>Leads to</h4>
          <p v-if="leadsTo.length === 0" class="quiet">Nothing yet.</p>
          <ul v-else class="links">
            <li v-for="row in leadsTo" :key="row.connection">
              <span>{{ nameOf(sourceById.get(row.destination)) }}<small v-if="row.notes.length > 0" class="note-count"> · {{ row.notes.length === 1 ? "1 note" : `${row.notes.length} notes` }}</small></span>
              <button type="button" class="icon-button" :disabled="busy" aria-label="Write a note on this connection" title="Write a note on this connection" @click="selectConnection(row.connection)">
                <Icon name="pencil" :size="14" />
              </button>
              <button type="button" class="icon-button" :disabled="busy" aria-label="Remove this connection" title="Remove this connection" @click="removeConnection(row.connection)">
                <Icon name="close" :size="14" />
              </button>
            </li>
          </ul>

          <h4>Notes</h4>
          <p v-if="selected.notes.length === 0" class="quiet">No notes yet. They go with the session when it is proposed.</p>
          <ul v-else class="notes">
            <li v-for="note in selected.notes" :key="note.note">{{ note.text }}</li>
          </ul>
          <form class="add-note" @submit.prevent="addNote(selected)">
            <textarea v-model="noteDraft" rows="2" maxlength="2000" placeholder="Write a note about this page" aria-label="New note"></textarea>
            <button type="submit" class="button outline" :disabled="busy || noteDraft.trim() === ''">Add note</button>
          </form>

          <div class="page-actions">
            <button type="button" class="button outline" :disabled="busy || graph.sources.length < 2" @click="connectingFrom = selected">
              <Icon name="plus" :size="16" />Connect to…
            </button>
            <button type="button" class="button danger" :disabled="busy" @click="removePage(selected)">
              <Icon name="trash" :size="16" />Remove page
            </button>
          </div>
        </template>
        <template v-else-if="selectedConnection">
          <h3 class="page-name">Connection</h3>
          <ul class="links">
            <li>
              <button type="button" class="text-button page-link" @click="showPage(selectedConnection.source)">
                {{ nameOf(sourceById.get(selectedConnection.source)) }}
              </button>
            </li>
            <li class="arrow" aria-hidden="true">led to</li>
            <li>
              <button type="button" class="text-button page-link" @click="showPage(selectedConnection.destination)">
                {{ nameOf(sourceById.get(selectedConnection.destination)) }}
              </button>
            </li>
          </ul>

          <h4>Notes</h4>
          <p v-if="selectedConnection.notes.length === 0" class="quiet">No notes yet. They go with the session when it is proposed.</p>
          <ul v-else class="notes">
            <li v-for="note in selectedConnection.notes" :key="note.note">{{ note.text }}</li>
          </ul>
          <form class="add-note" @submit.prevent="addConnectionNote(selectedConnection.connection)">
            <textarea v-model="connectionNoteDraft" rows="2" maxlength="2000" placeholder="Why did one page lead to the other?" aria-label="New note on this connection"></textarea>
            <button type="submit" class="button outline" :disabled="busy || connectionNoteDraft.trim() === ''">Add note</button>
          </form>

          <div class="page-actions">
            <button type="button" class="button danger" :disabled="busy" @click="removeConnection(selectedConnection.connection)">
              <Icon name="trash" :size="16" />Remove connection
            </button>
          </div>
        </template>
        <p v-else class="quiet">
          Click a page in the graph to see where it came from and where it leads, connect it to another page, or remove it.
          Click a connection to write a note on it.
        </p>
      </aside>
    </div>

    <footer v-if="graph" class="propose">
      <template v-if="proposed">
        <p v-if="proposed.merged">Added to <a :href="projectLink(proposed.project)">{{ proposed.name }}</a>.</p>
        <p v-else>
          Proposed to <a :href="projectLink(proposed.project)">{{ proposed.name }}</a>. A reviewer there can now accept it.
        </p>
      </template>
      <template v-else-if="recording">
        <p class="quiet">This session is still recording. Save it in the extension, then propose it here.</p>
      </template>
      <form v-else-if="project" class="propose-form" @submit.prevent="propose">
        <p class="into">Saved in <strong>{{ savedInto?.name ?? "this project" }}</strong>. Propose it so a reviewer can add it to the project's graph.</p>
        <button type="submit" class="button primary" :disabled="!canPropose">{{ busy ? "Proposing…" : "Propose to this project" }}</button>
      </form>
      <form v-else class="propose-form" @submit.prevent="propose">
        <label class="field">
          Propose to
          <select v-model="target">
            <option v-for="row in projects" :key="row.project" :value="row.project">{{ row.name }}</option>
            <option :value="NEW">A new project…</option>
          </select>
        </label>
        <label v-if="target === NEW" class="field grow">
          New project's name
          <input v-model="newName" type="text" maxlength="80" placeholder="What are you researching?" autocomplete="off" />
        </label>
        <button type="submit" class="button primary" :disabled="!canPropose">{{ busy ? "Proposing…" : "Propose" }}</button>
      </form>
    </footer>
  </Dialog>
</template>

<style scoped>
.review {
  width: min(1120px, calc(100vw - 32px));
  margin-top: 4vh;
}
.layout {
  display: flex;
  gap: var(--space-4);
  height: min(60vh, 560px);
}
/* The same canvas as a project's: its background and faint dot grid. */
.drawing {
  --graph-bg: var(--color-graph-bg);
  position: relative;
  flex: 1;
  min-width: 0;
  display: flex;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background-color: var(--color-graph-bg);
  background-image: radial-gradient(var(--color-graph-dot) 1px, transparent 1.2px);
  background-size: 20px 20px;
  background-position: 10px 10px;
  overflow: hidden;
  container-type: inline-size;
}
.empty {
  margin: auto;
}
.connecting {
  position: absolute;
  left: 50%;
  bottom: var(--space-3);
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-2) var(--space-4);
  border-radius: 999px;
  background: var(--color-text);
  color: var(--color-surface);
  font-size: var(--text-sm);
  white-space: nowrap;
}
.connecting .text-button {
  color: inherit;
  text-decoration: underline;
}
.panel {
  flex: none;
  width: 280px;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  overflow-y: auto;
}
.page-heading {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
}
.page-heading .icon-button {
  flex: none;
  width: 26px;
  height: 26px;
}
.page-name {
  flex: 1;
  min-width: 0;
  font-family: var(--font-title);
  font-size: var(--text-lg);
  overflow-wrap: anywhere;
}
.rename {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}
.rename input {
  flex: 1 1 100%;
  min-width: 0;
}
.url {
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
  overflow-wrap: anywhere;
}
h4 {
  margin-top: var(--space-3);
  font-size: var(--text-xs);
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--color-text-muted);
}
.links {
  list-style: none;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}
.links li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  padding: var(--space-1) var(--space-1) var(--space-1) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  font-size: var(--text-sm);
}
.links span {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.links .icon-button {
  flex: none;
  width: 26px;
  height: 26px;
}
.note-count {
  color: var(--color-text-muted);
}
.page-link {
  text-align: left;
  overflow-wrap: anywhere;
}
.links .arrow {
  border: none;
  padding: 0 var(--space-3);
  color: var(--color-text-muted);
  font-size: var(--text-xs);
}
.notes {
  list-style: none;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}
.notes li {
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  background: var(--color-page);
  font-size: var(--text-sm);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.add-note {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
.add-note textarea {
  padding: var(--space-2) var(--space-3);
  border: 1.5px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-sm);
  resize: vertical;
}
.add-note textarea:focus {
  outline: none;
  border-color: var(--color-accent);
}
.add-note .button {
  align-self: flex-start;
}
.page-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-top: var(--space-4);
}
.page-actions .button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.quiet {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}
.propose {
  padding-top: var(--space-4);
  border-top: 1px solid var(--color-border);
}
.propose-form {
  display: flex;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: var(--space-3);
}
.propose-form select {
  min-height: 44px;
  min-width: 220px;
  padding: 0 14px;
  border: 1.5px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
  font-weight: 400;
}
.propose-form select:focus {
  outline: none;
  border-color: var(--color-accent);
}
.propose-form .button {
  min-height: 44px;
}
.into {
  flex: 1;
  min-width: 240px;
  align-self: center;
}
.propose-form .grow {
  flex: 1;
  min-width: 200px;
}
@media (max-width: 760px) {
  .layout {
    flex-direction: column;
    height: auto;
  }
  .drawing {
    height: 50vh;
  }
  .panel {
    width: auto;
  }
}
</style>
