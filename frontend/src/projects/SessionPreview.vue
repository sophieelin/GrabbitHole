<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { call } from "../api/call.ts";
import { api } from "../api/client.ts";
import GraphCanvas from "../graph/GraphCanvas.vue";
import { shortName } from "../graph/labels.ts";
import type { Connection, GroupStyle, ProposalId, ResearchGraph, Source, SourceId } from "../graph/types.ts";
import Dialog from "../reusable/ui/Dialog.vue";
import Icon from "../reusable/ui/Icon.vue";

type ConnectionId = Connection["connection"];

/**
 * A session proposed to the project, shown before it is decided so the reader can see what
 * accepting it would add. Any member can open it. Its graph is drawn along the paths taken, and
 * clicking a page or a connection shows it beside the graph, with its notes. Nothing here changes
 * the session. A reviewer can accept or reject it from here, the same as from the list.
 */
const props = defineProps<{ proposal: ProposalId; proposerName: string; canReview: boolean; busy: boolean }>();
const emit = defineEmits<{ close: []; accept: []; reject: [reason: string] }>();

const graph = ref<ResearchGraph | null>(null);
const name = ref("");
const refusal = ref("");

onMounted(async () => {
  const result = await call("/sessions/proposal-graph", api.sessions["proposal-graph"]({ proposal: props.proposal }));
  if ("failed" in result) refusal.value = result.failed;
  else {
    graph.value = result.graph;
    name.value = result.name;
  }
});

const title = computed(() => name.value || "Untitled session");
const subtitle = computed(() => {
  const sources = graph.value?.sources.length ?? 0;
  const links = graph.value?.connections.length ?? 0;
  const counts = graph.value ? ` · ${sources === 1 ? "1 page" : `${sources} pages`}, ${links === 1 ? "1 link" : `${links} links`}` : "";
  return `Proposed by ${props.proposerName}${counts}`;
});

// The canvas's group view and its menu are for projects; a session is shown along its paths only.
const noGroups: GroupStyle[] = [];
const noGroupOf = new Map<SourceId, GroupStyle>();
const nonePicked = new Set<SourceId>();

const sourceById = computed(() => new Map(graph.value?.sources.map((source) => [source.source, source]) ?? []));
const nameOf = (source: Source | undefined) => (source ? shortName(source.url, 48) : "a removed page");

/** The page or the connection clicked, shown in the panel. At most one is set. */
const selectedId = ref<SourceId | null>(null);
const selectedConnectionId = ref<ConnectionId | null>(null);
const selected = computed(() => (selectedId.value === null ? null : (sourceById.value.get(selectedId.value) ?? null)));
const selectedConnection = computed(
  () => graph.value?.connections.find(({ connection }) => connection === selectedConnectionId.value) ?? null,
);
const cameFrom = computed(() => graph.value?.connections.filter(({ destination }) => destination === selectedId.value) ?? []);
const leadsTo = computed(() => graph.value?.connections.filter(({ source }) => source === selectedId.value) ?? []);

function showPage(source: SourceId | null) {
  selectedId.value = source;
  selectedConnectionId.value = null;
}
function showConnection(connection: ConnectionId) {
  selectedConnectionId.value = selectedConnectionId.value === connection ? null : connection;
  if (selectedConnectionId.value !== null) selectedId.value = null;
}

const rejecting = ref(false);
const reason = ref("");
</script>

<template>
  <Dialog class="preview" :title="title" :subtitle="subtitle" @close="emit('close')">
    <p v-if="refusal" class="refusal" role="alert">{{ refusal }}</p>
    <p v-if="graph === null && !refusal" class="quiet">Loading the session…</p>

    <div v-else-if="graph" class="layout">
      <div class="drawing" @contextmenu.capture.prevent.stop>
        <p v-if="graph.sources.length === 0" class="quiet empty">This session has no pages.</p>
        <GraphCanvas
          v-else
          :graph="graph"
          :selected="selectedId"
          :selected-connection="selectedConnectionId"
          :contributor-filter="null"
          :groups="noGroups"
          :group-of="noGroupOf"
          mode="path"
          :selecting="false"
          :picked="nonePicked"
          @select="showPage"
          @select-connection="showConnection"
        />
      </div>

      <aside class="panel" aria-label="Selected page">
        <template v-if="selected">
          <h3 class="page-name">{{ nameOf(selected) }}</h3>
          <a class="url" :href="selected.url" target="_blank" rel="noopener">{{ selected.url }}</a>

          <h4>Came from</h4>
          <p v-if="cameFrom.length === 0" class="quiet">Nothing; this page was opened directly.</p>
          <ul v-else class="links">
            <li v-for="row in cameFrom" :key="row.connection">
              <button type="button" class="text-button page-link" @click="showConnection(row.connection)">
                {{ nameOf(sourceById.get(row.source)) }}<small v-if="row.notes.length > 0" class="note-count"> · {{ row.notes.length === 1 ? "1 note" : `${row.notes.length} notes` }}</small>
              </button>
            </li>
          </ul>

          <h4>Leads to</h4>
          <p v-if="leadsTo.length === 0" class="quiet">Nothing.</p>
          <ul v-else class="links">
            <li v-for="row in leadsTo" :key="row.connection">
              <button type="button" class="text-button page-link" @click="showConnection(row.connection)">
                {{ nameOf(sourceById.get(row.destination)) }}<small v-if="row.notes.length > 0" class="note-count"> · {{ row.notes.length === 1 ? "1 note" : `${row.notes.length} notes` }}</small>
              </button>
            </li>
          </ul>

          <h4>Notes</h4>
          <p v-if="selected.notes.length === 0" class="quiet">No notes on this page.</p>
          <ul v-else class="notes">
            <li v-for="note in selected.notes" :key="note.note">{{ note.text }}</li>
          </ul>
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
          <p v-if="selectedConnection.notes.length === 0" class="quiet">No notes on this connection.</p>
          <ul v-else class="notes">
            <li v-for="note in selectedConnection.notes" :key="note.note">{{ note.text }}</li>
          </ul>
        </template>
        <p v-else class="quiet">
          These are the pages and links this session would add to the project. Click a page to see where it came from,
          where it leads and its notes, or click a connection to read its notes.
        </p>
      </aside>
    </div>

    <footer v-if="graph" class="decide">
      <template v-if="canReview">
        <form v-if="rejecting" class="reason" @submit.prevent="emit('reject', reason.trim())">
          <input v-model="reason" class="input" type="text" maxlength="300" placeholder="Reason (optional)" aria-label="Reason for rejecting" />
          <button type="button" class="button ghost" @click="rejecting = false">Cancel</button>
          <button type="submit" class="button danger-outline" :disabled="busy">Reject</button>
        </form>
        <template v-else>
          <p class="into">Accepting adds these pages, links and notes to the project's graph.</p>
          <button type="button" class="button ghost" :disabled="busy" @click="rejecting = true">Reject</button>
          <button type="button" class="button primary" :disabled="busy" @click="emit('accept')">
            <Icon name="check" :size="16" />Accept
          </button>
        </template>
      </template>
      <p v-else class="quiet">Waiting for a reviewer. Nothing is added to the project's graph until one accepts it.</p>
    </footer>
  </Dialog>
</template>

<style scoped>
.preview {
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
.panel {
  flex: none;
  width: 280px;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  overflow-y: auto;
}
.page-name {
  font-family: var(--font-title);
  font-size: var(--text-lg);
  overflow-wrap: anywhere;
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
  padding: var(--space-1) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  font-size: var(--text-sm);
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
.quiet {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}
.decide {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-2);
  padding-top: var(--space-4);
  border-top: 1px solid var(--color-border);
}
.decide .button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
}
.into {
  flex: 1;
  min-width: 240px;
}
.reason {
  flex: 1;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-2);
}
.reason .input {
  flex: 1;
  min-width: 200px;
  min-height: 44px;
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
