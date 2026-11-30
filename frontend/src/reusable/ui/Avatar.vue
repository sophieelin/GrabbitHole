<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(defineProps<{ username: string; size?: number }>(), { size: 28 });

/** Pairs of background and text colors; a username always maps to the same pair. */
const colors = [
  ["#eeecfa", "#473bb5"],
  ["#e6eef8", "#2f5683"],
  ["#e5f2ef", "#235f5a"],
  ["#f3eaf5", "#6a4374"],
  ["#f8efe0", "#74520f"],
  ["#f7e8ee", "#8f3f5d"],
];

const style = computed(() => {
  const sum = [...props.username].reduce((total, letter) => total + letter.charCodeAt(0), 0);
  const [background, color] = colors[sum % colors.length]!;
  return { background, color, width: `${props.size}px`, height: `${props.size}px`, fontSize: `${props.size * 0.43}px` };
});
</script>

<template>
  <span class="avatar" :style="style" :title="username">{{ username[0]?.toUpperCase() }}</span>
</template>

<style scoped>
.avatar {
  display: inline-grid;
  place-items: center;
  flex: none;
  border-radius: 50%;
  font-weight: 600;
  line-height: 1;
}
</style>
