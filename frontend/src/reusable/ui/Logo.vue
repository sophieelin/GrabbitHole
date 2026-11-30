<script setup lang="ts">
import { computed } from "vue";

/**
 * The Branch: GrabbitHole's mark. Two long, hollow rabbit ears meet at a notch and run down into one
 * junction; from it a stem drops to a solid node and a branch reaches down and right to another, like
 * a research path leaving its starting point. Drawn in `currentColor`, traced from the reference logo.
 *
 * `size` is the mark's height. Strokes keep the reference weight at large sizes and thicken at small
 * ones, so the ears stay open in a 16px favicon or a compact header.
 *
 * Set `wordmark` to show the name beside the mark. Without a wordmark the mark is decorative, so give
 * the surrounding link or heading its own accessible name.
 *
 * The same paths are in `public/favicon.svg`, `extension/popup.html`, and `extension/icons/`; change
 * them together.
 */
const props = withDefaults(defineProps<{ size?: number; wordmark?: boolean }>(), { size: 28, wordmark: false });

/** The drawing is 310 × 400 units; a stroke never gets thinner than 1.6 screen pixels. */
const VIEW_WIDTH = 310;
const VIEW_HEIGHT = 400;
const stroke = computed(() => Math.max(19, (1.6 * VIEW_HEIGHT) / props.size));
const width = computed(() => (props.size * VIEW_WIDTH) / VIEW_HEIGHT);
</script>

<template>
  <span class="logo" :class="{ withWordmark: wordmark }">
    <svg
      class="mark"
      :width="width"
      :height="size"
      viewBox="280 135 310 400"
      fill="none"
      stroke="currentColor"
      :stroke-width="stroke"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M422 348C372 298 308 248 306 196C304 166 324 150 346 151C376 152 398 186 413 222C425 252 431 280 430 348" />
      <path d="M428 276C442 226 470 178 500 160C528 144 562 152 566 188C570 228 520 286 438 344" />
      <path d="M420 348V452M432 350L512 392" />
      <circle cx="420" cy="480" r="36" fill="currentColor" stroke="none" />
      <circle cx="540" cy="410" r="33" fill="currentColor" stroke="none" />
    </svg>
    <span v-if="wordmark" class="wordmark" :style="{ fontSize: `${Math.round(size * 0.56)}px` }">GrabbitHole</span>
  </span>
</template>

<style scoped>
.logo {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--color-accent);
}
.mark {
  flex: none;
  display: block;
}
.wordmark {
  color: var(--color-text);
  font-weight: var(--weight-semibold);
  letter-spacing: -0.02em;
  line-height: 1;
  white-space: nowrap;
}
</style>
