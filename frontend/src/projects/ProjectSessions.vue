<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { call } from "../api/call.ts";
import { api } from "../api/client.ts";
import type { ProjectId } from "../graph/types.ts";
import type { GrabbitHoleWireHttp } from "../../../generated/wire.ts";
import Dialog from "../reusable/ui/Dialog.vue";
import { projectLink, projectSessionLink, route } from "../router.ts";
import SessionReview from "./SessionReview.vue";

type SessionRow = GrabbitHoleWireHttp["/projects/sessions"]["output"]["sessions"][number];

/**
 * The browsing sessions the signed-in user saved into this project from the extension, behind a
 * button on the project page. Choosing one opens it for review (`#/projects/<id>/sessions/<id>`),
 * where it can be edited and proposed to this project. Other members' saved sessions are private.
 */
const props = defineProps<{ project: string }>();
const emit = defineEmits<{ changed: [] }>();
const project = props.project as ProjectId;

const sessions = ref<SessionRow[] | null>(null);
const refusal = ref("");
const showList = ref(false);

async function load() {
  const result = await call("/projects/sessions", api.projects.sessions({ project }));
  if ("failed" in result) refusal.value = result.failed;
  else sessions.value = result.sessions;
}
onMounted(load);

const reviewing = computed(() => (route.value.page === "project" ? (route.value.session ?? null) : null));

function open(row: SessionRow) {
  showList.value = false;
  window.location.hash = projectSessionLink(project, row.browsingSession);
}

function closeReview() {
  window.location.hash = projectLink(project);
}
// However the review is left (its close button, or the link to the project it shows after proposing),
// the project's graph and proposals may have changed.
watch(reviewing, (now, before) => {
  if (now !== null || before === null) return;
  void load();
  emit("changed");
});
</script>

<template>
  <button type="button" class="button outline" @click="showList = true">Saved sessions · {{ sessions?.length ?? 0 }}</button>

  <Dialog v-if="showList" title="Your saved sessions" subtitle="Saved into this project from the extension. Only you can see them until you propose one." @close="showList = false">
    <p v-if="refusal" class="refusal" role="alert">{{ refusal }}</p>
    <p v-else-if="sessions === null" class="quiet">Loading…</p>
    <p v-else-if="sessions.length === 0" class="quiet">
      None yet. Record a session with the GrabbitHole extension and save it into this project.
    </p>
    <ul v-else class="list">
      <li v-for="row in sessions" :key="row.browsingSession">
        <button type="button" class="session" @click="open(row)">
          <span class="name" :class="{ untitled: !row.name }">{{ row.name || "Untitled session" }}</span>
          <span v-if="row.status === 'ACTIVE'" class="recording">Recording</span>
          <span class="open">Review →</span>
        </button>
      </li>
    </ul>
  </Dialog>

  <SessionReview v-if="reviewing" :key="reviewing" :session="reviewing" :project="project" @close="closeReview" />
</template>

<style scoped>
.quiet {
  color: var(--color-text-muted);
}
.list {
  list-style: none;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
.session {
  display: flex;
  align-items: baseline;
  gap: var(--space-3);
  width: 100%;
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.session:hover {
  border-color: var(--color-text);
}
.name {
  flex: 1;
  min-width: 0;
  font-family: var(--font-title);
  font-size: var(--text-lg);
  font-weight: 700;
  overflow-wrap: anywhere;
}
.name.untitled {
  font-weight: 400;
  font-style: italic;
  color: var(--color-text-muted);
}
.recording {
  flex: none;
  font-size: var(--text-xs);
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--color-pending);
}
.open {
  flex: none;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}
</style>
