
<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { titleOf } from "../graph/labels.ts";
import type {
  Note,
  ResearchGraph,
  SourceId,
} from "../graph/types.ts";

type Connection = ResearchGraph["connections"][number];
type ConnectionId = Connection["connection"];

const props = defineProps<{
  graph: ResearchGraph;
  connection: Connection;
  busy: boolean;
  currentUser: string | null;
}>();

const emit = defineEmits<{
  close: [];
  selectSource: [source: SourceId];
  proposeNote: [connection: ConnectionId, text: string];
  proposeNoteEdit: [note: Note, text: string];
  proposeNoteRemoval: [note: Note];
  proposeRemoval: [connection: ConnectionId];
}>();

const sourceNames = computed(
  () => new Map(props.graph.sources.map(
    ({ source, url }) => [source, titleOf(url)],
  )),
);

const fromName = computed(
  () => sourceNames.value.get(props.connection.source) ?? "Unknown source",
);

const toName = computed(
  () => sourceNames.value.get(props.connection.destination) ?? "Unknown source",
);

const draft = ref("");
const editingNote = ref<string | null>(null);
const editDraft = ref("");

watch(
  () => props.connection.connection,
  () => {
    draft.value = "";
    editingNote.value = null;
    editDraft.value = "";
  },
);

function submitNote() {
  const text = draft.value.trim();
  if (!text || props.busy) return;
  emit("proposeNote", props.connection.connection, text);
  draft.value = "";
}

function startEditing(note: Note) {
  if (note.author !== props.currentUser) return;
  editingNote.value = note.note;
  editDraft.value = note.text;
}

function cancelEditing() {
  editingNote.value = null;
  editDraft.value = "";
}

function submitEdit(note: Note) {
  if (note.author !== props.currentUser || props.busy) return;

  const text = editDraft.value.trim();
  if (!text || text === note.text) return;

  emit("proposeNoteEdit", note, text);
  cancelEditing();
}
</script>

<template>
  <aside class="panel" aria-label="Connection details">
    <header class="panel-header">
      <div>
        <p class="eyebrow">CONNECTION</p>
        <h2>Connection details</h2>
      </div>

      <button
        type="button"
        class="close"
        aria-label="Close connection details"
        @click="emit('close')"
      >
        ×
      </button>
    </header>

    <section class="endpoints">
      <div>
        <h3>FROM</h3>
        <button
          type="button"
          class="source-link"
          @click="emit('selectSource', connection.source)"
        >
          {{ fromName }}
        </button>
      </div>

      <span class="direction" aria-hidden="true">→</span>

      <div>
        <h3>TO</h3>
        <button
          type="button"
          class="source-link"
          @click="emit('selectSource', connection.destination)"
        >
          {{ toName }}
        </button>
      </div>
    </section>

    <section v-if="connection.contributors.length">
      <h3>Contributed by</h3>
      <p class="contributors">
        {{ connection.contributors.map(({ username }) => username).join(", ") }}
      </p>
    </section>

    <section class="notes-section">
      <h3>Connection notes</h3>

      <p v-if="connection.notes.length === 0" class="muted">
        No notes on this connection yet.
      </p>

      <div
        v-for="note in connection.notes"
        :key="note.note"
        class="note-card"
      >
        <form
          v-if="editingNote === note.note"
          class="note-form"
          @submit.prevent="submitEdit(note)"
        >
          <textarea
            v-model="editDraft"
            rows="3"
            maxlength="2000"
            aria-label="Edit connection note"
          />

          <div class="actions">
            <button
              type="submit"
              class="button small"
              :disabled="
                busy ||
                !editDraft.trim() ||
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
          </div>
        </form>

        <template v-else>
          <p class="note-text">{{ note.text }}</p>

          <div class="note-meta">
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

      <form class="note-form new-note" @submit.prevent="submitNote">
        <textarea
          v-model="draft"
          rows="3"
          maxlength="2000"
          placeholder="Why does this connection matter?"
          aria-label="New connection note"
        />

        <button
          type="submit"
          class="button small"
          :disabled="busy || !draft.trim()"
        >
          Propose note
        </button>
      </form>
    </section>

    <button
      type="button"
      class="text-button danger remove"
      :disabled="busy"
      @click="emit('proposeRemoval', connection.connection)"
    >
      Propose removing this connection
    </button>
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

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.eyebrow,
h3 {
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--color-text-muted);
}

.eyebrow {
  margin-bottom: 8px;
}

h2 {
  font-size: var(--text-xl);
  line-height: 1.3;
}

.close {
  flex: none;
  width: 30px;
  height: 30px;
  border: 0;
  background: transparent;
  color: var(--color-text-muted);
  font-size: 24px;
  cursor: pointer;
}

section {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding-top: var(--space-4);
  border-top: 1px solid var(--color-line);
}

.endpoints {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 20px minmax(0, 1fr);
  align-items: center;
  gap: 10px;
}

.endpoints > div {
  min-width: 0;
}

.direction {
  color: var(--color-text-muted);
  font-size: 20px;
}

.source-link {
  display: block;
  padding: 5px 0;
  border: 0;
  background: transparent;
  color: var(--color-accent-strong);
  font: inherit;
  font-size: var(--text-sm);
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;
}

.source-link:hover {
  text-decoration: underline;
}

.contributors,
.muted {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.notes-section {
  gap: 14px;
}

.note-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
}

.note-text {
  font-size: var(--text-sm);
  line-height: 1.6;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.note-meta,
.actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 12px;
}

.note-meta {
  color: var(--color-text-muted);
  font-size: var(--text-xs);
}

.note-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

textarea {
  width: 100%;
  padding: 10px;
  border: 1px solid var(--color-border);
  border-radius: 7px;
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-sm);
  line-height: 1.5;
  resize: vertical;
}

textarea:focus {
  outline: none;
  border-color: var(--color-accent);
  box-shadow: var(--focus-ring);
}

.note-form .button {
  align-self: flex-start;
}

.remove {
  margin-top: auto;
  padding-top: var(--space-4);
  font-size: var(--text-sm);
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
