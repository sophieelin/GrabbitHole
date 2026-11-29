<script setup lang="ts">
import { onMounted, ref } from "vue";
import { call } from "../api/call.ts";
import { api } from "../api/client.ts";
import type { GrabbitHoleWireHttp } from "../../../generated/wire.ts";
import { sessionLink } from "../router.ts";

type Session = GrabbitHoleWireHttp["/sessions/list"]["output"]["sessions"][number];

/**
 * The signed-in user's browsing sessions, newest first, as the extension saved them. Opening one
 * shows its graph on its own, where it can be edited and proposed to a project.
 */
const sessions = ref<Session[] | null>(null);
const refusal = ref("");

async function load() {
  const result = await call("/sessions/list", api.sessions.list({}));
  if ("failed" in result) refusal.value = result.failed;
  else sessions.value = result.sessions;
}
onMounted(load);
defineExpose({ load });
</script>

<template>
  <section class="sessions" aria-labelledby="sessions-heading">
    <h2 id="sessions-heading">Your saved sessions</h2>
    <p v-if="refusal" class="refusal" role="alert">{{ refusal }}</p>
    <p v-else-if="sessions === null" class="quiet">Loading your sessions…</p>
    <p v-else-if="sessions.length === 0" class="quiet">
      No sessions yet. Record one with the GrabbitHole extension and save it; it will show up here to review and propose.
    </p>
    <ul v-else class="list">
      <li v-for="row in sessions" :key="row.browsingSession">
        <a class="session" :href="sessionLink(row.browsingSession)">
          <span class="name" :class="{ untitled: !row.name }">{{ row.name || "Untitled session" }}</span>
          <span v-if="row.status === 'ACTIVE'" class="recording">Recording</span>
          <span class="open">Review →</span>
        </a>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.sessions {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}
h2 {
  font-size: var(--text-xl);
  padding-bottom: var(--space-2);
  border-bottom: 1px solid var(--color-border);
}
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
  padding: var(--space-3) var(--space-5);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  text-decoration: none;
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
