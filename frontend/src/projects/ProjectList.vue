<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { call } from "../api/call.ts";
import { api } from "../api/client.ts";
import type { Invitation, Project } from "../graph/types.ts";
import { projectLink, route } from "../router.ts";
import Icon from "../reusable/ui/Icon.vue";
import SessionList from "./SessionList.vue";
import SessionReview from "./SessionReview.vue";

/** The saved session open for review, from `#/sessions/<id>`; closing it goes back to the list. */
const reviewing = computed(() => (route.value.page === "projects" ? (route.value.session ?? null) : null));
const sessionList = ref<InstanceType<typeof SessionList> | null>(null);
function closeReview() {
  window.location.hash = "#/";
  void Promise.all([load(), sessionList.value?.load()]);
}

/** The signed-in user's research projects, and a form to start a new one. */
const projects = ref<Project[] | null>(null);
const refusal = ref("");
const name = ref("");
const creating = ref(false);

async function load() {
  const result = await call("/projects/mine", api.projects.mine({}));
  if ("failed" in result) refusal.value = result.failed;
  else projects.value = [...result.projects].sort((a, b) => a.name.localeCompare(b.name));
}

/** Invitations to other people's projects that this user has not answered. */
const invitations = ref<Invitation[]>([]);
async function loadInvitations() {
  const result = await call("/invitations/mine", api.invitations.mine({}));
  if (!("failed" in result)) invitations.value = result.invitations;
}
async function answer({ invitation }: Invitation, accept: boolean) {
  refusal.value = "";
  const result = accept
    ? await call("/invitations/accept", api.invitations.accept({ invitation }))
    : await call("/invitations/decline", api.invitations.decline({ invitation }));
  if ("failed" in result) refusal.value = result.failed;
  await Promise.all([loadInvitations(), load()]);
}
onMounted(() => Promise.all([load(), loadInvitations()]));

async function create() {
  if (name.value.trim() === "" || creating.value) return;
  creating.value = true;
  refusal.value = "";
  const result = await call("/projects/create", api.projects.create({ name: name.value.trim() }));
  creating.value = false;
  if ("failed" in result) {
    refusal.value = result.failed;
    return;
  }
  name.value = "";
  window.location.hash = projectLink(result.project);
}
</script>

<template>
  <section class="page">
    <header class="heading">
      <h1>Projects</h1>
      <form class="create" @submit.prevent="create">
        <label class="field">
          <span class="visually-hidden">New project</span>
          <input v-model="name" type="text" maxlength="80" placeholder="Name a new project…" autocomplete="off" />
        </label>
        <button type="submit" class="button primary" :disabled="creating || name.trim() === ''">
          <Icon name="plus" :size="16" />{{ creating ? "Creating…" : "Create project" }}
        </button>
      </form>
    </header>
    <p v-if="refusal" class="banner danger" role="alert">{{ refusal }}</p>

    <section v-if="invitations.length" class="group" aria-labelledby="invitations-title">
      <h2 id="invitations-title" class="section-label">Invitations</h2>
      <ul class="card rows" aria-label="Invitations">
        <li v-for="row in invitations" :key="row.invitation" class="invitation">
          <span>You're invited to <strong>{{ row.name }}</strong></span>
          <span class="answers">
            <button type="button" class="button ghost small" @click="answer(row, false)">Decline</button>
            <button type="button" class="button primary small" @click="answer(row, true)">Join</button>
          </span>
        </li>
      </ul>
    </section>

    <section class="group" aria-labelledby="projects-title">
      <h2 id="projects-title" class="section-label">
        Your projects<span v-if="projects?.length" class="count">{{ projects.length }}</span>
      </h2>
      <p v-if="projects === null && !refusal" class="card empty">Loading your projects…</p>
      <div v-else-if="projects?.length === 0" class="card empty">
        <p class="empty-title">No projects yet</p>
        <p>Name one above, or record a browsing session with the extension and add it to a new project from there.</p>
      </div>
      <ul v-else-if="projects" class="card rows">
        <li v-for="row in projects" :key="row.project">
          <a class="project" :href="projectLink(row.project)">
            <span class="name">{{ row.name }}</span>
            <span class="open">Open graph<Icon name="chevron" :size="14" /></span>
          </a>
        </li>
      </ul>
    </section>

    <SessionList ref="sessionList" />
    <SessionReview v-if="reviewing" :key="reviewing" :session="reviewing" @close="closeReview" />
  </section>
</template>

<style scoped>
.page {
  max-width: 880px;
  margin: var(--space-4) auto 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
}
.heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--space-4);
}
.create {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex: 0 1 420px;
}
.create .field {
  flex: 1;
}
.create .button {
  min-height: 36px;
}
.group {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
.section-label {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-left: 2px;
}
.count {
  font-weight: 400;
  color: var(--color-text-subtle);
  font-variant-numeric: tabular-nums;
}
.rows {
  list-style: none;
  padding: 0;
  overflow: hidden;
}
.rows > li + li {
  border-top: 1px solid var(--color-line);
}
.invitation {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--space-3);
  padding: 10px var(--space-3) 10px var(--space-4);
}
.invitation strong {
  font-weight: var(--weight-semibold);
}
.answers {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}
.project {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  min-height: 48px;
  padding: 10px var(--space-4);
  color: var(--color-text);
  text-decoration: none;
  transition: background-color 0.12s;
}
.project:hover {
  background: var(--color-surface-muted);
}
.project:focus-visible {
  outline-offset: -2px;
}
.name {
  font-weight: var(--weight-medium);
  overflow-wrap: anywhere;
}
.open {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: var(--text-sm);
  color: var(--color-text-subtle);
}
.open svg {
  rotate: -90deg;
}
.project:hover .open {
  color: var(--color-accent);
}
.empty {
  padding: var(--space-8) var(--space-6);
  text-align: center;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}
.empty p {
  max-width: 420px;
  margin: 0 auto;
}
.empty-title {
  margin-bottom: 4px !important;
  font-size: var(--text-base);
  font-weight: var(--weight-semibold);
  color: var(--color-text);
}
@media (max-width: 600px) {
  .create {
    flex: 1 1 100%;
  }
}
</style>
