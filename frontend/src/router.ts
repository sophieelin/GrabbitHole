import { computed, ref } from "vue";

/**
 * A small hash router: `#/` is the project list, `#/projects/<id>` is one project's research graph,
 * and `#/projects/<id>/sessions/<session>` is that project with one of the user's saved browsing
 * sessions open for review. Hash links need nothing from the server and survive a reload.
 */
export type Route = { page: "projects" } | { page: "project"; project: string; session?: string };

function parse(hash: string): Route {
  const [, kind, id, sub, subId] = hash.replace(/^#/, "").split("/");
  if (kind === "projects" && id && sub === "sessions" && subId) {
    return { page: "project", project: decodeURIComponent(id), session: decodeURIComponent(subId) };
  }
  if (kind === "projects" && id) return { page: "project", project: decodeURIComponent(id) };
  return { page: "projects" };
}

const hash = ref(window.location.hash);
window.addEventListener("hashchange", () => (hash.value = window.location.hash));

export const route = computed(() => parse(hash.value));
export const projectLink = (project: string) => `#/projects/${encodeURIComponent(project)}`;
export const projectSessionLink = (project: string, session: string) =>
  `${projectLink(project)}/sessions/${encodeURIComponent(session)}`;
