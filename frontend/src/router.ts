import { computed, ref } from "vue";

/**
 * A small hash router: `#/` is the project list, `#/projects/<id>` is one project's research graph,
 * and `#/sessions/<id>` is the project list with one saved browsing session open for review. Hash
 * links need nothing from the server and survive a reload.
 */
export type Route = { page: "projects"; session?: string } | { page: "project"; project: string };

function parse(hash: string): Route {
  const [, kind, id] = hash.replace(/^#/, "").split("/");
  if (kind === "projects" && id) return { page: "project", project: decodeURIComponent(id) };
  if (kind === "sessions" && id) return { page: "projects", session: decodeURIComponent(id) };
  return { page: "projects" };
}

const hash = ref(window.location.hash);
window.addEventListener("hashchange", () => (hash.value = window.location.hash));

export const route = computed(() => parse(hash.value));
export const projectLink = (project: string) => `#/projects/${encodeURIComponent(project)}`;
export const sessionLink = (session: string) => `#/sessions/${encodeURIComponent(session)}`;
