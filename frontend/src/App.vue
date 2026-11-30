<script setup lang="ts">
import { onMounted, ref } from "vue";
import ProjectList from "./projects/ProjectList.vue";
import ProjectPage from "./projects/ProjectPage.vue";
import PasswordForm from "./reusable/PasswordForm.vue";
import SignIn from "./reusable/SignIn.vue";
import { useSession } from "./reusable/session.ts";
import Avatar from "./reusable/ui/Avatar.vue";
import Logo from "./reusable/ui/Logo.vue";
import Menu from "./reusable/ui/Menu.vue";
import { route } from "./router.ts";

const { me, checked, load, signOut } = useSession();
onMounted(load);

/** Whether the sign-in screen is showing the form to create an account; its heading follows it. */
const creating = ref(false);
</script>

<template>
  <header v-if="me" class="topbar">
    <div class="topbar-inner">
      <a class="brand" href="#/" aria-label="GrabbitHole, all projects"><Logo :size="27" wordmark /></a>
      <Menu label="Account">
        <template #button><Avatar :username="me.username" :size="28" /></template>
        <p class="signed-in">Signed in as <strong>{{ me.username }}</strong></p>
        <hr />
        <button type="button" class="menu-item" @click="signOut">Sign out</button>
      </Menu>
    </div>
  </header>
  <main v-if="checked" class="content" :class="{ signedOut: !me }">
    <template v-if="me">
      <ProjectPage v-if="route.page === 'project'" :key="route.project" :project="route.project" />
      <ProjectList v-else />
    </template>
    <SignIn
      v-else
      :title="creating ? 'Create your account.' : 'Welcome back.'"
      :lead="creating ? 'Save, share, and build on your paths of research.' : 'Pick up where your curiosity left off.'"
    >
      <PasswordForm v-model:creating="creating" />
    </SignIn>
  </main>
</template>

<style scoped>
.topbar {
  position: sticky;
  top: 0;
  z-index: 20;
  border-bottom: 1px solid var(--color-border);
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: saturate(1.4) blur(8px);
}
.topbar-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  max-width: 1280px;
  height: 52px;
  margin: 0 auto;
  padding: 0 var(--space-6);
}
.brand {
  display: inline-flex;
  margin-left: -4px;
  padding: 4px;
  border-radius: var(--radius-sm);
  text-decoration: none;
}
.topbar :deep(.menu > .icon-button) {
  width: 36px;
  height: 36px;
  border-radius: 50%;
}
.signed-in {
  padding: 6px 10px;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}
.signed-in strong {
  font-weight: var(--weight-semibold);
  color: var(--color-text);
}
.content {
  padding: var(--space-6) var(--space-6) var(--space-12);
}
.content.signedOut {
  padding: 0;
}
@media (max-width: 600px) {
  .topbar-inner {
    padding: 0 var(--space-4);
  }
  .content {
    padding: var(--space-4) var(--space-4) var(--space-8);
  }
}
</style>
