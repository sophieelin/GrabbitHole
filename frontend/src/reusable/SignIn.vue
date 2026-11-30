<script setup lang="ts">
import { useSession } from "./session.ts";
import Logo from "./ui/Logo.vue";

/**
 * The signed-out screen: the logo, a heading and a line under it, and the ways of signing in the app
 * offers, put inside, such as `PasswordForm`. On a wide screen a branding panel sits beside the
 * form: a drawing of a research path branching left to right, and a line about what the app is for.
 * On a narrow screen the form stands alone.
 */
defineProps<{ title: string; lead?: string }>();
const { error } = useSession();
</script>

<template>
  <div class="sign-in">
    <section class="side">
      <Logo class="brand" :size="33" wordmark />
      <div class="form">
        <header>
          <h1>{{ title }}</h1>
          <p v-if="lead" class="lead">{{ lead }}</p>
        </header>
        <p v-if="error" class="banner danger" role="alert">{{ error }}</p>
        <slot />
      </div>
    </section>

    <div class="art">
      <div class="composition">
        <!-- A research path read left to right: where it started, three pages it led to, and four more beyond. -->
        <svg class="graph" viewBox="0 0 520 420" fill="none" aria-hidden="true">
          <g stroke="#9d91e0" stroke-width="3.5" stroke-linecap="round">
            <path d="M88 210C150 196 196 140 241 86" />
            <path d="M88 210L241 224" />
            <path d="M88 210C150 226 196 290 241 363" />
            <path d="M241 86L475 44M241 86L475 155M241 224L475 266M241 363L475 377" />
          </g>
          <circle cx="88" cy="210" r="66" fill="#e6e2fa" stroke="#cfc8f4" stroke-width="2" />
          <circle cx="88" cy="210" r="43" fill="#5549cd" />
          <g fill="#ffffff" stroke="#9d91e0" stroke-width="3.5">
            <circle cx="241" cy="86" r="25" />
            <circle cx="241" cy="224" r="25" />
            <circle cx="241" cy="363" r="25" />
            <circle cx="475" cy="44" r="25" />
            <circle cx="475" cy="155" r="25" />
            <circle cx="475" cy="266" r="25" />
            <circle cx="475" cy="377" r="25" />
          </g>
        </svg>
        <div class="tagline">
          <p class="tagline-title">Follow your curiosity.</p>
          <p class="tagline-lead">Discover, connect, and build on what you find. Together.</p>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.sign-in {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  min-height: 100vh;
  background: var(--color-surface);
}
.side {
  display: flex;
  flex-direction: column;
  padding: var(--space-8) var(--space-12);
}
.brand {
  align-self: flex-start;
}
.form {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  width: 100%;
  max-width: 360px;
  margin: auto;
  padding: var(--space-12) 0;
}
h1 {
  font-size: var(--text-3xl);
  letter-spacing: -0.025em;
}
.lead {
  margin-top: var(--space-2);
  font-size: var(--text-lg);
  color: var(--color-text-muted);
}
/* The branding panel: one centered block of drawing and words on a flat lavender field. */
.art {
  display: flex;
  align-items: center;
  justify-content: center;
  /* The same 16px inset on every side, so the panel reads as one card with even corners. */
  margin: var(--space-4);
  padding: var(--space-12) var(--space-8);
  border-radius: var(--radius-xl);
  background: var(--color-accent-soft);
}
.composition {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 36px;
  width: 100%;
  max-width: 460px;
}
.graph {
  width: 100%;
  max-width: 380px;
  height: auto;
}
.tagline {
  text-align: center;
}
.tagline-title {
  font-size: 30px;
  font-weight: var(--weight-semibold);
  line-height: 1.2;
  letter-spacing: -0.025em;
  color: var(--color-text);
}
.tagline-lead {
  margin-top: var(--space-3);
  font-size: var(--text-lg);
  color: var(--color-text-muted);
}
@media (max-width: 880px) {
  .sign-in {
    grid-template-columns: 1fr;
  }
  .art {
    display: none;
  }
  .side {
    padding: var(--space-6);
  }
  .brand {
    align-self: center;
  }
  .form {
    margin: 0 auto;
    padding-top: var(--space-12);
  }
}
</style>
