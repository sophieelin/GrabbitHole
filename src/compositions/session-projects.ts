import { endpoint, receive, respond } from "@mit-sdg/sync-engine/boundary";
import { each, former, no, where } from "@mit-sdg/sync-engine/language";
import { concepts } from "../concepts.ts";
import { textInput } from "./reusable/inputs.ts";

const { Collaborating, DiscoveryLinking, Registering, SignIn } = concepts;

/**
 * The signed-in user creates a project, so the extension can propose a session to it. It answers
 * only once the project's main graph is associated, so the project can take a proposal right away.
 */
const CreateProject = endpoint(
  "/projects/create",
  ({ session, user, name, project }) =>
    receive({ session, name })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(Collaborating.createProject({ owner: user, name }).responds({ project }))
      .afterFlowSettles()
      .then(
        where(Collaborating._getItem({ project }).is({}))
          .then(respond({ project }))
          .named("ready"),

        where(no(Collaborating._getItem({ project })))
          .then(respond({ error: "PROJECT_GRAPH_NOT_FOUND" }))
          .named("noGraph"),
      ),
  { validators: { input: textInput } },
);

/** The projects the user is a member of, by name. */
const ProjectsOf = former("the projects of (user)", ({ user }, { project, name }) =>
  each(Collaborating._projectsOf({ user }).is({ project, name })).form({ project, name }),
);

/** The signed-in user lists the projects they are a member of. */
const ListMyProjects = endpoint(
  "/projects/mine",
  ({ session, user }) =>
    receive({ session })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(respond({ projects: ProjectsOf({ user }) })),
  { validators: { input: textInput } },
);

/**
 * The user's projects whose main graph already has a source at this exact URL, each with the people
 * credited with that source. It includes the user when they are one of them; the caller decides
 * whom to mention.
 */
const ProjectsWithPage = former(
  "the projects of (user) whose graph has (url)",
  ({ user, url }, { project, name, graph, source, contributor, username }) =>
    each(Collaborating._projectsOf({ user }).is({ project, name }))
      .where(
        Collaborating._getItem({ project }).is({ item: graph }),
        DiscoveryLinking._sourceByUrl({ graph, url }).is({ source }),
      )
      .form({
        project,
        name,
        contributors: each(DiscoveryLinking._sourceContributors({ source }).is({ contributor }))
          .where(Registering._username({ user: contributor }).is({ username }))
          .form({ user: contributor, username }),
      }),
);

/**
 * While browsing, the signed-in user asks whether a page is already in one of their projects'
 * graphs, and who put it there. Only the caller's own projects are searched.
 */
const FindPageInProjects = endpoint(
  "/projects/with-page",
  ({ session, user, url }) =>
    receive({ session, url })
      .then(SignIn.use({ session }).responds({ subject: user }))
      .then(respond({ projects: ProjectsWithPage({ user, url }) })),
  { validators: { input: textInput } },
);

export const composition = { CreateProject, ListMyProjects, FindPageInProjects };
