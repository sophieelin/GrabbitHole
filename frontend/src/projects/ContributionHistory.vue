
<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { GrabbitHoleWireHttp } from "../../../generated/wire.ts";
import type {
  Member,
  ResearchGraph,
  UserId,
  ProposalId,
} from "../graph/types.ts";
import Dialog from "../reusable/ui/Dialog.vue";
import { describeChange, isSessionChange } from "./describe.ts";

type HistoryProposal =
  GrabbitHoleWireHttp["/projects/contributions/history"]["output"]["proposals"][number];

type Status = "PENDING" | "ACCEPTED" | "REJECTED";
type Filter = Status | "ALL" | "UNREAD";

const props = defineProps<{
  proposals: HistoryProposal[];
  graph: ResearchGraph;
  members: Member[];
  currentUser: UserId | null;
  mode: "mine" | "review-history";
  busy: boolean;
  loading: boolean;
  error: string;
}>();

const emit = defineEmits<{
  withdraw: [proposal: ProposalId];
  acknowledge: [proposal: ProposalId];
  /** Open a proposed session as a graph. */
  preview: [proposal: ProposalId, proposerName: string];
}>();


const filter = ref<Filter>("ALL");


watch(
  () => props.mode,
  () => {
    filter.value = "ALL";
  },
);


const filters = computed<{ value: Filter; label: string }[]>(() =>
  
props.mode === "mine"
  ? [
      { value: "ALL", label: "All" },
      { value: "UNREAD", label: "Unread" },
      { value: "PENDING", label: "Pending" },
      { value: "ACCEPTED", label: "Accepted" },
      { value: "REJECTED", label: "Rejected" },
    ]

    : [
        { value: "ALL", label: "All" },
        { value: "ACCEPTED", label: "Accepted" },
        { value: "REJECTED", label: "Rejected" },
      ],
);

const visible = computed(() =>
  props.proposals.filter((proposal) => {
    if (proposal.status === "WITHDRAWN") return false;

    if (props.mode === "mine") {
      if (
        props.currentUser === null ||
        proposal.proposer !== props.currentUser
      ) {
        return false;
      }
    } else if (
      proposal.status !== "ACCEPTED" &&
      proposal.status !== "REJECTED"
    ) {
      return false;
    }

    
if (filter.value === "UNREAD") {
  return (
    props.mode === "mine" &&
    !proposal.seen &&
    (proposal.status === "ACCEPTED" ||
      proposal.status === "REJECTED")
  );
}

return filter.value === "ALL" || proposal.status === filter.value;

  }),
);

function username(user: string): string {
  return (
    props.members.find((member) => member.user === user)?.username ??
    "Former member"
  );
}

const withdrawing = ref<ProposalId | null>(null);

function askWithdraw(proposal: ProposalId) {
  withdrawing.value = proposal;
}

function confirmWithdraw() {
  if (withdrawing.value === null) return;
  emit("withdraw", withdrawing.value);
  withdrawing.value = null;
}
</script>

<template>
  <section class="contribution-list">
    <div class="filters segmented" role="group" aria-label="Filter contributions">
      <button
        v-for="option in filters"
        :key="option.value"
        type="button"
        :class="{ active: filter === option.value }"
        :aria-pressed="filter === option.value"
        @click="filter = option.value"
      >
        {{ option.label }}
      </button>
    </div>

    <p v-if="loading" class="message" role="status">
      Loading contributions…
    </p>

    <p v-else-if="error" class="banner danger" role="alert">
      {{ error }}
    </p>

    
<p v-else-if="visible.length === 0" class="message empty">
  <template v-if="filter === 'UNREAD'">
    You're all caught up! No unread review decisions.
  </template>
  <template v-else>
    No {{ filter === "ALL" ? "" : filter.toLowerCase() + " " }}
    contributions to display.
  </template>
</p>


    <ul v-else class="entries">
      <li
        v-for="proposal in visible"
        :key="proposal.proposal"
        class="entry"
      >
        <div class="entry-header">
          <span class="badge status" :class="proposal.status.toLowerCase()">
            {{ proposal.status.toLowerCase() }}
          </span>


<span
  v-if="
    mode === 'mine' &&
    proposal.proposer === currentUser &&
    !proposal.seen &&
    (proposal.status === 'ACCEPTED' ||
      proposal.status === 'REJECTED')
  "
  class="badge new-decision"
>
  New
</span>


          <span class="author">
            Proposed by {{ proposal.proposerName }}
          </span>
        </div>

        <p class="summary">
          {{ describeChange(proposal.change, graph) }}
        </p>

        <p v-if="proposal.status === 'PENDING'" class="detail">
          Awaiting reviewer decision
        </p>

        <p
          v-if="proposal.reviewer"
          class="detail"
        >
          Reviewed by {{ username(proposal.reviewer) }}
        </p>

        <div
          v-if="proposal.status === 'REJECTED'"
          class="feedback"
        >
          <strong>Reviewer's feedback</strong>
          <p>{{ proposal.reason || "No reason provided." }}</p>
        </div>

        <div
          v-if="
            mode === 'mine' &&
            proposal.status === 'PENDING' &&
            proposal.proposer === currentUser
          "
          class="actions"
        >
          <button
            v-if="isSessionChange(proposal.change)"
            type="button"
            class="button small outline"
            @click="emit('preview', proposal.proposal, proposal.proposerName)"
          >
            Preview
          </button>
          <button
            type="button"
            class="button small danger-outline"
            :disabled="busy"
            @click="askWithdraw(proposal.proposal)"
          >
            Withdraw proposal
          </button>
        </div>


<div
  v-if="
    mode === 'mine' &&
    proposal.proposer === currentUser &&
    !proposal.seen &&
    (proposal.status === 'ACCEPTED' ||
      proposal.status === 'REJECTED')
  "
  class="actions"
>
  <button
    type="button"
    class="button small"
    :disabled="busy"
    @click="emit('acknowledge', proposal.proposal)"
  >
    Mark as seen
  </button>
</div>

      </li>
    </ul>

    <Dialog
      v-if="withdrawing !== null"
      title="Withdraw this proposal?"
      @close="withdrawing = null"
    >
      <div class="confirm">
        <p class="quiet">
          This proposal will no longer be reviewed. You can submit
          a new proposal if you want to make changes.
        </p>

        <div class="confirm-actions">
          <button type="button" class="button" @click="withdrawing = null">
            Cancel
          </button>

          <button
            type="button"
            class="button danger"
            :disabled="busy"
            @click="confirmWithdraw"
          >
            Withdraw
          </button>
        </div>
      </div>
    </Dialog>
  </section>
</template>

<style scoped>
.contribution-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  width: 100%;
}

.filters {
  align-self: flex-start;
}

.entries {
  list-style: none;
  padding: 0;
  margin: 0;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  overflow: hidden;
}

.entry {
  padding: 14px var(--space-4);
}

.entry + .entry {
  border-top: 1px solid var(--color-line);
}

.entry-header {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 6px;
}

.status {
  text-transform: capitalize;
}

.author,
.detail,
.message {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.empty {
  padding: var(--space-8) var(--space-4);
  border: 1px dashed var(--color-border);
  border-radius: var(--radius-lg);
  text-align: center;
}

.summary {
  font-size: var(--text-base);
  line-height: 1.55;
  overflow-wrap: anywhere;
}

.detail {
  margin-top: 4px;
  font-size: var(--text-xs);
}


.new-decision {
  background: var(--color-accent-soft);
  color: var(--color-accent-strong);
  font-weight: var(--weight-semibold);
}

.feedback {
  margin-top: 10px;
  padding: 10px 12px;
  border-left: 2px solid var(--color-danger);
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  background: var(--color-surface-muted);
  font-size: var(--text-sm);
}

.feedback strong {
  display: block;
  margin-bottom: 2px;
  font-weight: var(--weight-semibold);
}

.actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 10px;
}

.confirm {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.confirm .quiet {
  font-size: var(--text-sm);
}

.confirm-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-2);
  margin-top: var(--space-2);
}
</style>
