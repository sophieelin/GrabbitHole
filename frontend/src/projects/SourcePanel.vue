<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { labelOf, titleOf } from "../graph/labels.ts";
import { copySourceUrl, webAddress } from "../graph/sourceActions.ts";
import Icon from "../reusable/ui/Icon.vue";
import type { GroupId, GroupStyle, Note, ResearchGraph, Source, SourceId } from "../graph/types.ts";
type ConnectionId = ResearchGraph["connections"][number]["connection"];

/**
 * Everything recorded about one source: its URL, the notes on it, who contributed it, and the
 * pages it was reached from and led to. Changes are proposals, sent up for the page to submit.
 */
const props = defineProps<{
  graph: ResearchGraph;
  source: Source;
  busy: boolean;
  groups: GroupStyle[];
  group: GroupStyle | null;
  /** The view the graph is in, so the panel can offer the other one. */
  mode: "group" | "path";
  currentUser: string | null;
}>();
const emit = defineEmits<{
  select: [source: SourceId];
  close: [];
  proposeNote: [text: string];
  proposeNoteEdit: [note: Note, text: string];
  proposeNoteRemoval: [note: Note];
  proposeRemoval: [];
  proposeConnectionRemoval: [connection: ConnectionId];
  proposeConnectionNote: [connection: ConnectionId, text: string];
  switchView: [];
  setGroup: [group: GroupId | null];
  newGroup: [name: string];
}>();

/** Choosing "New group…" swaps the list for a name box; the new group takes this source. */
const naming = ref(false);
const groupName = ref("");
function pickGroup(event: Event) {
  const select = event.target as HTMLSelectElement;
  if (select.value === "new") {
    naming.value = true;
    select.value = props.group?.group ?? "";
  } else emit("setGroup", select.value === "" ? null : (select.value as GroupId));
}
function makeGroup() {
  if (groupName.value.trim() === "") return;
  emit("newGroup", groupName.value.trim());
  groupName.value = "";
  naming.value = false;
}

const label = computed(() => labelOf(props.source.url));
/** The address to link to; null when the stored URL is not a web page, which is then shown but not linked. */
const href = computed(() => webAddress(props.source.url));

/** Copying the address: the copy icon turns into a check for a moment, or says the copy failed. */
const copyResult = ref<"copied" | "failed" | null>(null);
let copyTimer: ReturnType<typeof setTimeout> | undefined;
async function copyUrl() {
  const copied = await copySourceUrl(props.source.url);
  clearTimeout(copyTimer);
  copyResult.value = copied ? "copied" : "failed";
  copyTimer = setTimeout(() => (copyResult.value = null), copied ? 1500 : 3000);
}
const copyLabel = computed(() => (copyResult.value === "copied" ? "Copied" : copyResult.value === "failed" ? "Couldn't copy" : "Copy URL"));
onBeforeUnmount(() => clearTimeout(copyTimer));
const urlOf = computed(() => new Map(props.graph.sources.map(({ source, url }) => [source, url])));

function neighbours(end: "source" | "destination") {
  const other = end === "source" ? "destination" : "source";
  return props.graph.connections
    .filter((connection) => connection[end] === props.source.source)
    .map((connection) => ({ connection, id: connection[other], url: urlOf.value.get(connection[other]) ?? "" }));
}
const reachedFrom = computed(() => neighbours("destination"));
const ledTo = computed(() => neighbours("source"));

const draft = ref("");
const editingNote = ref<string | null>(null);
const editDraft = ref("");

const notingConnection = ref<ConnectionId | null>(null);

const connectionDraft = ref("");

function startConnectionNote(connection: ConnectionId) {
  notingConnection.value = connection;
  connectionDraft.value = "";
}

function cancelConnectionNote() {
  notingConnection.value = null;
  connectionDraft.value = "";
}

function submitConnectionNote() {
  const connection = notingConnection.value;
  const text = connectionDraft.value.trim();

  if (connection === null || text === "") return;

  emit("proposeConnectionNote", connection, text);
  cancelConnectionNote();
}


function startEditing(note: Note) {
  editingNote.value = note.note;
  editDraft.value = note.text;
}

function cancelEditing() {
  editingNote.value = null;
  editDraft.value = "";
}



function submitNoteEdit(note: Note) {
  const updated = editDraft.value.trim();

  if (updated === "" || updated === note.text) return;

  emit("proposeNoteEdit", note, updated);
  cancelEditing();
}

watch(
  () => props.source.source,
  () => {
    draft.value = "";
    naming.value = false;
    cancelEditing();
    cancelConnectionNote();
    clearTimeout(copyTimer);
    copyResult.value = null;
  },
);
function submitNote() {
  if (draft.value.trim() === "") return;
  emit("proposeNote", draft.value.trim());
  draft.value = "";
}
</script>

<template>
  <aside class="panel" aria-label="Selected source">
    <header>
      <p class="section-label">Source</p>
      <button type="button" class="icon-button close" aria-label="Close" title="Close" @click="emit('close')"><Icon name="close" :size="16" /></button>
    </header>
    <h2>{{ label.page || label.site }}</h2>
    <div class="address">
      <a v-if="href" class="url" :href="href" target="_blank" rel="noopener noreferrer" :title="source.url">
        <span class="url-text">{{ source.url }}</span>
        <span class="open" title="Open website"><Icon name="external" :size="14" /><span class="visually-hidden">(opens in a new tab)</span></span>
      </a>
      <span v-else class="url" :title="source.url"><span class="url-text">{{ source.url }}</span></span>
      <button
        type="button"
        class="icon-button copy"
        :class="copyResult"
        :title="copyLabel"
        :aria-label="copyLabel"
        @click="copyUrl"
      >
        <Icon :name="copyResult === 'copied' ? 'check' : 'copy'" :size="16" />
      </button>
    </div>
    <button type="button" class="button small other" @click="emit('switchView')">
      {{ mode === "group" ? "See how we got here" : "See it in its group" }}
    </button>

    <section>
      <h3>Group</h3>
      <form v-if="naming" class="grouping" @submit.prevent="makeGroup">
        <input v-model="groupName" type="text" maxlength="40" placeholder="Group name" aria-label="New group name" />
        <button type="submit" class="button small" :disabled="busy || groupName.trim() === ''">Add</button>
        <button type="button" class="text-button small" @click="naming = false">Cancel</button>
      </form>
      <div v-else class="grouping">
        <span v-if="group" class="dot" :style="{ background: group.color }"></span>
        <select :value="group?.group ?? ''" :disabled="busy" aria-label="Group" @change="pickGroup">
          <option value="">No group</option>
          <option v-for="row in groups" :key="row.group" :value="row.group">{{ row.name }}</option>
          <option value="new">New group…</option>
        </select>
      </div>
    </section>

    <section>
      <h3>Notes</h3>
      <p v-if="source.notes.length === 0" class="quiet">No notes on this source yet.</p>
      
<ul v-else class="notes">
  <li v-for="note in source.notes" :key="note.note">
    <template v-if="editingNote === note.note">
      <form class="add" @submit.prevent="submitNoteEdit(note)">
        <textarea
          v-model="editDraft"
          rows="3"
          maxlength="2000"
          aria-label="Edit note"
        ></textarea>

        <button
          type="submit"
          class="button small"
          :disabled="busy || editDraft.trim() === '' || editDraft.trim() === note.text"
        >
          Propose edit
        </button>

        <button
          type="button"
          class="text-button small"
          @click="cancelEditing"
        >
          Cancel
        </button>
      </form>
    </template>

    <template v-else>
      <p class="note">{{ note.text }}</p>

      <p class="by">
        <span>{{ note.authorName }}</span>

        <button
          v-if="currentUser !== null && note.author === currentUser"
          type="button"
          class="text-button small"
          :disabled="busy"
          @click="startEditing(note)"
        >
          Edit
        </button>

        <button
          type="button"
          class="text-button small"
          :disabled="busy"
          @click="emit('proposeNoteRemoval', note)"
        >
          Propose removing
        </button>
      </p>
    </template>
  </li>
</ul>

      <form class="add" @submit.prevent="submitNote">
        <textarea v-model="draft" rows="3" maxlength="2000" placeholder="Why does this source matter?" aria-label="New note"></textarea>
        <button type="submit" class="button small" :disabled="busy || draft.trim() === ''">Propose note</button>
      </form>
    </section>

    <section v-if="reachedFrom.length">
      <h3>Reached from</h3>
      <ul class="links">
        <li v-for="row in reachedFrom" :key="row.connection.connection">
          <button type="button" class="text-button link" @click="emit('select', row.id)">{{ titleOf(row.url) }}</button>
          
<div
  v-for="note in row.connection.notes"
  :key="note.note"
  class="connection-note"
>
  <template v-if="editingNote === note.note">
    <form class="add" @submit.prevent="submitNoteEdit(note)">
      <textarea
        v-model="editDraft"
        rows="3"
        maxlength="2000"
        aria-label="Edit connection note"
      ></textarea>

      <button
        type="submit"
        class="button small"
        :disabled="
          busy ||
          editDraft.trim() === '' ||
          editDraft.trim() === note.text
        "
      >
        Propose edit
      </button>

      <button
        type="button"
        class="text-button small"
        @click="cancelEditing"
      >
        Cancel
      </button>
    </form>
  </template>

  <template v-else>
    <p class="note">{{ note.text }}</p>

    <div class="connection-note-meta">
      <span>{{ note.authorName }}</span>

      <button
        v-if="currentUser !== null && note.author === currentUser"
        type="button"
        class="text-button small"
        :disabled="busy"
        @click="startEditing(note)"
      >
        Edit
      </button>

      <button
        type="button"
        class="text-button small"
        :disabled="busy"
        @click="emit('proposeNoteRemoval', note)"
      >
        Propose removing
      </button>
    </div>
  </template>
</div>


          <div class="connection-tools">
            <button
              type="button"
              class="text-button small"
              :disabled="busy"
              @click="startConnectionNote(row.connection.connection)"
            >
              Add note
            </button>

            <button
              type="button"
              class="text-button small danger-link"
              :disabled="busy"
              @click="emit('proposeConnectionRemoval', row.connection.connection)"
            >
              Propose removing connection
            </button>
          </div>

          <form
            v-if="notingConnection === row.connection.connection"
            class="add"
            @submit.prevent="submitConnectionNote"
          >
            <textarea
              v-model="connectionDraft"
              rows="3"
              maxlength="2000"
              placeholder="Explain the relationship between these sources"
              aria-label="Connection note"
            ></textarea>

            <button
              type="submit"
              class="button small"
              :disabled="busy || connectionDraft.trim() === ''"
            >
              Propose note
            </button>

            <button
              type="button"
              class="text-button small"
              @click="cancelConnectionNote"
            >
              Cancel
            </button>
          </form>
        </li>
      </ul>
    </section>

    <section v-if="ledTo.length">
      <h3>Led to</h3>
      <ul class="links">
        <li v-for="row in ledTo" :key="row.connection.connection">
          <button type="button" class="text-button link" @click="emit('select', row.id)">{{ titleOf(row.url) }}</button>
          
<div
  v-for="note in row.connection.notes"
  :key="note.note"
  class="connection-note"
>
  <template v-if="editingNote === note.note">
    <form class="add" @submit.prevent="submitNoteEdit(note)">
      <textarea
        v-model="editDraft"
        rows="3"
        maxlength="2000"
        aria-label="Edit connection note"
      ></textarea>

      <button
        type="submit"
        class="button small"
        :disabled="
          busy ||
          editDraft.trim() === '' ||
          editDraft.trim() === note.text
        "
      >
        Propose edit
      </button>

      <button
        type="button"
        class="text-button small"
        @click="cancelEditing"
      >
        Cancel
      </button>
    </form>
  </template>

  <template v-else>
    <p class="note">{{ note.text }}</p>

    <div class="connection-note-meta">
      <span>{{ note.authorName }}</span>

      <button
        v-if="currentUser !== null && note.author === currentUser"
        type="button"
        class="text-button small"
        :disabled="busy"
        @click="startEditing(note)"
      >
        Edit
      </button>

      <button
        type="button"
        class="text-button small"
        :disabled="busy"
        @click="emit('proposeNoteRemoval', note)"
      >
        Propose removing
      </button>
    </div>
  </template>
</div>

          <div class="connection-tools">
            <button
              type="button"
              class="text-button small"
              :disabled="busy"
              @click="startConnectionNote(row.connection.connection)"
            >
              Add note
            </button>

            <button
              type="button"
              class="text-button small danger-link"
              :disabled="busy"
              @click="emit('proposeConnectionRemoval', row.connection.connection)"
            >
              Propose removing connection
            </button>
          </div>

          <form
            v-if="notingConnection === row.connection.connection"
            class="add"
            @submit.prevent="submitConnectionNote"
          >
            <textarea
              v-model="connectionDraft"
              rows="3"
              maxlength="2000"
              placeholder="Explain the relationship between these sources"
              aria-label="Connection note"
            ></textarea>

            <button
              type="submit"
              class="button small"
              :disabled="busy || connectionDraft.trim() === ''"
            >
              Propose note
            </button>

            <button
              type="button"
              class="text-button small"
              @click="cancelConnectionNote"
            >
              Cancel
            </button>
          </form>
        </li>
      </ul>
    </section>

    <section v-if="source.contributors.length">
      <h3>Contributed by</h3>
      <p>{{ source.contributors.map(({ username }) => username).join(", ") }}</p>
    </section>

    <button type="button" class="text-button danger remove" :disabled="busy" @click="emit('proposeRemoval')">Propose removing this source</button>
  </aside>
</template>

<style scoped>
.panel {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  width: 340px;
  flex: none;
  padding: var(--space-4) var(--space-5) var(--space-5);
  border-left: 1px solid var(--color-border);
  background: var(--color-surface);
  overflow-y: auto;
}
header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: calc(-1 * var(--space-3));
}
.close {
  width: var(--control-sm);
  height: var(--control-sm);
  margin-right: -6px;
}
h3 {
  font-size: var(--text-xs);
  font-weight: var(--weight-semibold);
  color: var(--color-text-muted);
}
h2 {
  font-size: var(--text-xl);
  line-height: 1.3;
  overflow-wrap: anywhere;
}
/* The address, up to two lines and then cut short, with the copy button beside it. */
.address {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
  min-width: 0;
  margin-top: calc(-1 * var(--space-2));
}
.url {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  flex: 1;
  min-width: 0;
  padding-top: 6px;
  font-family: var(--font-mono);
  font-size: 11.5px;
  color: var(--color-text-muted);
  text-decoration: none;
}
.url-text {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
}
a.url:hover .url-text {
  color: var(--color-accent-strong);
  text-decoration: underline;
}
.open {
  flex: none;
  display: grid;
  margin-top: 1px;
}
.copy {
  width: var(--control-sm);
  height: var(--control-sm);
}
.copy.copied {
  color: var(--color-accepted);
}
.copy.failed {
  color: var(--color-danger);
}
section {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding-top: var(--space-4);
  border-top: 1px solid var(--color-line);
}
ul {
  list-style: none;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}
.notes > li {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.note {
  padding: 8px 10px;
  border-radius: var(--radius-md);
  background: var(--color-surface-muted);
  font-size: var(--text-base);
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.by {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}
.by > span:first-child {
  margin-right: auto;
}
.text-button.small {
  font-size: var(--text-xs);
  font-weight: 400;
  color: var(--color-text-muted);
}
.text-button.small:hover:not(:disabled) {
  color: var(--color-text);
}
.text-button.small.danger-link {
  color: var(--color-danger);
}
.text-button.small.danger-link:hover:not(:disabled) {
  color: var(--color-danger-strong);
}
.link {
  color: var(--color-text);
  overflow-wrap: anywhere;
}
.link:hover:not(:disabled) {
  color: var(--color-accent-strong);
}
.grouping {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
.grouping select,
.grouping input {
  flex: 1;
  min-width: 0;
  height: var(--control-md);
  padding: 0 8px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  font-size: var(--text-sm);
}
.grouping select:hover,
.grouping input:hover {
  border-color: var(--color-border-strong);
}
.grouping select:focus,
.grouping input:focus {
  outline: none;
  border-color: var(--color-accent);
  box-shadow: var(--focus-ring);
}
.grouping .button {
  min-height: var(--control-md);
}
.dot {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.other {
  align-self: flex-start;
}
.add {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-2);
}
.add .text-button.small {
  align-self: flex-start;
}
textarea {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  font-size: var(--text-sm);
  line-height: 1.5;
  resize: vertical;
}
textarea::placeholder {
  color: var(--color-text-subtle);
}
textarea:hover {
  border-color: var(--color-border-strong);
}
textarea:focus {
  outline: none;
  border-color: var(--color-accent);
  box-shadow: var(--focus-ring);
}
.remove {
  margin-top: auto;
  padding-top: var(--space-4);
  font-size: var(--text-sm);
  font-weight: 400;
}
.connection-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 14px;
  margin-top: 6px;
}
.connection-note {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 8px;
}
.connection-note-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 12px;
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}
@media (max-width: 800px) {
  .panel {
    width: 100%;
    border-left: 0;
    border-top: 1px solid var(--color-border);
    overflow-y: visible;
  }
}
</style>
