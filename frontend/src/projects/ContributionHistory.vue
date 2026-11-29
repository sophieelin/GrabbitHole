
<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { GrabbitHoleWireHttp } from "../../../generated/wire.ts";
import type {
  Member,
  ResearchGraph,
  UserId,
  ProposalId,
} from "../graph/types.ts";
import { describeChange } from "./describe.ts";

type HistoryProposal =
  GrabbitHoleWireHttp["/projects/contributions/history"]["output"]["proposals"][number];

type Status = "PENDING" | "ACCEPTED" | "REJECTED";
type Filter = Status | "ALL";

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
}>();

const filter = ref<Filter>("PENDING");

watch(
  () => props.mode,
  (mode) => {
    filter.value = mode === "mine" ? "PENDING" : "ALL";
  },
  { immediate: true },
);

const filters = computed<{ value: Filter; label: string }[]>(() =>
  props.mode === "mine"
    ? [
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
    <div class="filters" role="group" aria-label="Filter contributions">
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

    <p v-else-if="error" class="error" role="alert">
      {{ error }}
    </p>

    <p v-else-if="visible.length === 0" class="message">
      No {{ filter === "ALL" ? "" : filter.toLowerCase() + " " }}contributions
      to display.
    </p>

    <ul v-else class="entries">
      <li
        v-for="proposal in visible"
        :key="proposal.proposal"
        class="entry"
      >
        <div class="entry-header">
          <span class="status" :class="proposal.status.toLowerCase()">
            {{ proposal.status.toLowerCase() }}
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
            type="button"
            class="withdraw-button"
            :disabled="busy"
            @click="askWithdraw(proposal.proposal)"
          >
            Withdraw proposal
          </button>
        </div>
      </li>
    </ul>

    <div
      v-if="withdrawing !== null"
      class="confirm-overlay"
      @click.self="withdrawing = null"
    >
      <div
        class="confirm-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Confirm withdrawal"
      >
        <h3>Withdraw this proposal?</h3>

        <p>
          This proposal will no longer be reviewed. You can submit
          a new proposal if you want to make changes.
        </p>

        <div class="confirm-actions">
          <button
            type="button"
            class="cancel-button"
            @click="withdrawing = null"
          >
            Cancel
          </button>

          <button
            type="button"
            class="withdraw-button"
            :disabled="busy"
            @click="confirmWithdraw"
          >
            Withdraw
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.contribution-list {
  width: 100%;
}

.filters {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 20px;
}

.filters button {
  padding: 8px 16px;
  border: 1px solid var(--color-border);
  border-radius: 999px;
  background: var(--color-surface);
  color: var(--color-text-muted);
  font: inherit;
  font-size: var(--text-sm);
  cursor: pointer;
}

.filters button.active {
  background: var(--color-text);
  border-color: var(--color-text);
  color: var(--color-surface);
}

.entries {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.entry {
  padding: 16px 20px;
  border: 1px solid var(--color-border);
  border-radius: 10px;
  background: var(--color-surface);
}

.entry-header {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 10px;
}

.status {
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--color-page);
  font-size: var(--text-xs);
  font-weight: 700;
  text-transform: capitalize;
}

.status.accepted {
  color: #286f6a;
}

.status.rejected {
  color: var(--color-danger);
}

.status.pending {
  color: #85601a;
}

.author,
.detail,
.message {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.summary {
  font-size: var(--text-sm);
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.detail {
  margin-top: 8px;
}

.feedback {
  margin-top: 12px;
  padding: 12px;
  background: var(--color-page);
  border-left: 3px solid var(--color-danger);
  border-radius: 4px;
  font-size: var(--text-sm);
}

.feedback strong {
  display: block;
  margin-bottom: 5px;
}

.actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 14px;
}

.withdraw-button {
  padding: 8px 14px;
  border: 1px solid var(--color-danger);
  border-radius: 7px;
  background: transparent;
  color: var(--color-danger);
  font: inherit;
  font-size: var(--text-sm);
  cursor: pointer;
}

.withdraw-button:disabled {
  opacity: 0.5;
  cursor: default;
}

.cancel-button {
  padding: 8px 14px;
  border: 1px solid var(--color-border);
  border-radius: 7px;
  background: var(--color-surface);
  font: inherit;
  cursor: pointer;
}

.confirm-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(0, 0, 0, 0.4);
}

.confirm-dialog {
  width: min(100%, 420px);
  padding: 24px;
  border-radius: 12px;
  background: var(--color-surface);
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.18);
}

.confirm-dialog h3 {
  margin-bottom: 12px;
}

.confirm-dialog p {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
  line-height: 1.5;
}

.confirm-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 20px;
}

.error {
  color: var(--color-danger);
}
</style>
