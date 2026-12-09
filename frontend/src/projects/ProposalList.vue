<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import type { PendingProposal, ProposalId } from "../graph/types.ts";
import Icon from "../reusable/ui/Icon.vue";
import { isSessionChange } from "./describe.ts";

/** A pending proposal as the list shows it. Removals proposed together share a batch. */
export type ReviewRow = PendingProposal & {
  summary: string;
  /** The batch a source removal was proposed in, or null. */
  batch: string | null;
  /** For a source removal: the source's name, or null when it is no longer in the graph. */
  sourceName: string | null;
};

/**
 * The proposals waiting for review on a project. A reviewer accepts or rejects each one. Source
 * removals proposed together by one person are shown as one batch: a checkbox per source, checked
 * to remove it and unchecked to keep it, then one Apply that accepts and rejects each proposal on
 * its own.
 */
const props = defineProps<{
  proposals: ReviewRow[];
  canReview: boolean;
  busy: boolean;
  refusal: string;
}>();
const emit = defineEmits<{
  accept: [proposal: ProposalId];
  reject: [proposal: ProposalId, reason: string];
  decideBatch: [accept: ProposalId[], reject: ProposalId[]];
  /** Open a proposed session as a graph. */
  preview: [row: ReviewRow];
}>();

type Entry = { kind: "one"; row: ReviewRow } | { kind: "batch"; key: string; proposerName: string; rows: ReviewRow[] };
const entries = computed<Entry[]>(() => {
  const entries: Entry[] = [];
  const batches = new Map<string, Extract<Entry, { kind: "batch" }>>();
  for (const row of props.proposals) {
    if (row.batch === null) {
      entries.push({ kind: "one", row });
      continue;
    }
    const key = `${row.proposer}:${row.batch}`;
    let entry = batches.get(key);
    if (!entry) {
      entry = { kind: "batch", key, proposerName: row.proposerName, rows: [] };
      batches.set(key, entry);
      entries.push(entry);
    }
    entry.rows.push(row);
  }
  // A batch with only one removal left reads as an ordinary proposal.
  return entries.map((entry) => (entry.kind === "batch" && entry.rows.length === 1 ? { kind: "one", row: entry.rows[0]! } : entry));
});

/** Which removals in a batch the reviewer keeps checked (to remove). Every one starts checked. */
const kept = reactive(new Set<ProposalId>());
const removes = (row: ReviewRow) => row.sourceName !== null && !kept.has(row.proposal);
function toggle(row: ReviewRow) {
  if (kept.has(row.proposal)) kept.delete(row.proposal);
  else kept.add(row.proposal);
}
function apply(rows: ReviewRow[]) {
  emit(
    "decideBatch",
    rows.filter(removes).map(({ proposal }) => proposal),
    rows.filter((row) => !removes(row)).map(({ proposal }) => proposal),
  );
}
function applyLabel(rows: ReviewRow[]) {
  const removing = rows.filter(removes).length;
  const keeping = rows.length - removing;
  if (keeping === 0) return `Remove all ${removing}`;
  if (removing === 0) return `Keep all ${keeping}`;
  return `Remove ${removing}, keep ${keeping}`;
}

const rejecting = ref<ProposalId | null>(null);
const reason = ref("");
function reject(proposal: ProposalId) {
  emit("reject", proposal, reason.value.trim());
  rejecting.value = null;
  reason.value = "";
}
</script>

<template>
  <section class="proposals" aria-label="Proposals waiting for review">
    <h3 class="section-label">Waiting for review<span class="count">{{ proposals.length }}</span></h3>
    <p v-if="refusal" class="refusal" role="alert">{{ refusal }}</p>
    <ul class="rows">
      <template v-for="entry in entries" :key="entry.kind === 'one' ? entry.row.proposal : entry.key">
        <li v-if="entry.kind === 'one'">
          <span class="badge pending status">Pending</span>
          <span class="summary">{{ entry.row.summary }} <span class="by">from {{ entry.row.proposerName }}</span></span>
          <button v-if="isSessionChange(entry.row.change)" type="button" class="button outline small" @click="emit('preview', entry.row)">Preview</button>
          <template v-if="canReview">
            <form v-if="rejecting === entry.row.proposal" class="reason" @submit.prevent="reject(entry.row.proposal)">
              <input v-model="reason" class="input" type="text" maxlength="300" placeholder="Reason (optional)" aria-label="Reason for rejecting" />
              <button type="button" class="button ghost small" @click="rejecting = null">Cancel</button>
              <button type="submit" class="button small danger-outline" :disabled="busy">Reject</button>
            </form>
            <span v-else class="actions">
              <button type="button" class="button ghost small" :disabled="busy" @click="rejecting = entry.row.proposal">Reject</button>
              <button type="button" class="button soft small" :disabled="busy" @click="emit('accept', entry.row.proposal)"><Icon name="check" :size="14" />Accept</button>
            </span>
          </template>
          <span v-else class="by">A reviewer decides</span>
        </li>
        <li v-else class="batch">
          <div class="head">
            <span class="badge pending status">Pending</span>
            <span class="summary">Remove {{ entry.rows.length }} sources <span class="by">from {{ entry.proposerName }}</span></span>
            <span v-if="canReview" class="actions">
              <button type="button" class="button soft small" :disabled="busy" @click="apply(entry.rows)">{{ applyLabel(entry.rows) }}</button>
            </span>
            <span v-else class="by">A reviewer decides each one</span>
          </div>
          <p v-if="canReview" class="hint">Checked sources are removed; unchecked ones are kept.</p>
          <ul class="sources">
            <li v-for="row in entry.rows" :key="row.proposal">
              <label v-if="canReview" :class="{ gone: row.sourceName === null }">
                <input type="checkbox" :checked="removes(row)" :disabled="busy || row.sourceName === null" @change="toggle(row)" />
                <span>{{ row.sourceName ?? "A source no longer in the graph" }}</span>
              </label>
              <span v-else :class="{ gone: row.sourceName === null }">{{ row.sourceName ?? "A source no longer in the graph" }}</span>
            </li>
          </ul>
        </li>
      </template>
    </ul>
  </section>
</template>

<style scoped>
.proposals {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
.section-label {
  display: flex;
  align-items: center;
  gap: 6px;
}
.count {
  font-weight: 400;
  color: var(--color-text-subtle);
  font-variant-numeric: tabular-nums;
}
ul {
  list-style: none;
  padding: 0;
  display: flex;
  flex-direction: column;
}
.rows {
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  overflow: hidden;
}
.rows > li {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-3);
  padding: 10px var(--space-3) 10px var(--space-4);
  font-size: var(--text-base);
}
.rows > li + li {
  border-top: 1px solid var(--color-line);
}
.rows > .batch {
  flex-direction: column;
  align-items: stretch;
  gap: var(--space-2);
}
.batch .head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-3);
}
.hint {
  margin-left: calc(62px + var(--space-3));
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}
.sources {
  gap: 2px;
  margin-left: calc(62px + var(--space-3));
  font-size: var(--text-sm);
}
.sources label {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  cursor: pointer;
}
.sources input {
  accent-color: var(--color-danger);
}
.gone {
  color: var(--color-text-muted);
  font-style: italic;
}
.status {
  flex: none;
  justify-content: center;
  width: 62px;
}
.summary {
  flex: 1;
  min-width: 200px;
  overflow-wrap: anywhere;
}
.by {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}
.actions,
.reason {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}
.reason .input {
  width: 220px;
  min-height: var(--control-sm);
  margin-right: var(--space-1);
  font-size: var(--text-sm);
}
@media (max-width: 600px) {
  .hint,
  .sources {
    margin-left: 0;
  }
  .reason {
    flex-wrap: wrap;
  }
  .reason .input {
    width: 100%;
  }
}
</style>
