<script setup lang="ts">
import { onMounted, ref } from "vue";
import type { GroupId, GroupStyle } from "../graph/types.ts";
import Dialog from "../reusable/ui/Dialog.vue";

/**
 * The project's topic groups: add one, rename one, or delete one (the page asks first; its sources
 * become ungrouped and stay in the graph).
 * Opened from the selection toolbar's "Create new group…", `assigning` is how many selected
 * sources the new group will take, and the name box starts focused.
 */
const props = defineProps<{ name: string; groups: GroupStyle[]; busy: boolean; refusal: string; assigning?: number }>();
const emit = defineEmits<{ close: []; create: [name: string]; rename: [group: GroupId, name: string]; remove: [group: GroupId] }>();

const fresh = ref("");
const freshInput = ref<HTMLInputElement | null>(null);
onMounted(() => {
  if (props.assigning) freshInput.value?.focus();
});
function create() {
  if (fresh.value.trim() === "") return;
  emit("create", fresh.value.trim());
  fresh.value = "";
}
function rename(group: GroupStyle, event: Event) {
  const input = event.target as HTMLInputElement;
  const name = input.value.trim();
  if (name === "" || name === group.name) input.value = group.name;
  else emit("rename", group.group, name);
}
</script>

<template>
  <Dialog title="Groups" :subtitle="name" @close="emit('close')">
    <div class="groups">
      <p v-if="groups.length === 0" class="quiet">No groups yet. Make one for each topic in your research, then put sources in it from the source panel.</p>
      <ul v-else>
        <li v-for="group in groups" :key="group.group">
          <span class="dot" :style="{ background: group.color }"></span>
          <input :value="group.name" type="text" maxlength="40" :aria-label="`Name of ${group.name}`" @change="rename(group, $event)" @keydown.enter="($event.target as HTMLInputElement).blur()" />
          <span class="count">{{ group.count }} {{ group.count === 1 ? "source" : "sources" }}</span>
          <button type="button" class="text-button danger" :disabled="busy" @click="emit('remove', group.group)">Delete</button>
        </li>
      </ul>
      <p v-if="assigning" class="quiet">
        The new group will hold the {{ assigning }} selected {{ assigning === 1 ? "source" : "sources" }}.
      </p>
      <form class="add" @submit.prevent="create">
        <label class="field">
          New group
          <input ref="freshInput" v-model="fresh" type="text" maxlength="40" autocomplete="off" placeholder="A topic, like Chemistry" />
        </label>
        <button type="submit" class="button primary" :disabled="busy || fresh.trim() === ''">{{ assigning ? "Create and assign" : "Add group" }}</button>
      </form>
      <p v-if="refusal" class="refusal" role="alert">{{ refusal }}</p>
    </div>
  </Dialog>
</template>

<style scoped>
.groups {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}
ul {
  list-style: none;
  padding: 0;
}
li {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: 6px 0;
  border-bottom: 1px solid var(--color-line);
}
li:first-child {
  border-top: 1px solid var(--color-line);
}
.dot {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
li input {
  flex: 1;
  min-width: 0;
  height: var(--control-md);
  margin-left: -6px;
  padding: 0 6px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: none;
  font-weight: var(--weight-medium);
}
li input:hover {
  border-color: var(--color-border);
}
li input:focus {
  outline: none;
  border-color: var(--color-accent);
  box-shadow: var(--focus-ring);
  background: var(--color-surface);
}
.count {
  flex: none;
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}
.text-button {
  font-size: var(--text-sm);
  font-weight: 400;
}
.add {
  display: flex;
  align-items: flex-end;
  gap: var(--space-3);
}
.add .field {
  flex: 1;
}
.add .button {
  min-height: 36px;
}
.quiet {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}
</style>
