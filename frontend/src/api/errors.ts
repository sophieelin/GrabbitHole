/**
 * The sentence to show for each HTTP category, by endpoint outside `/auth`. Each refusal is mapped
 * to its category in `src/host/http.ts`. Add a line here for each endpoint you write.
 */
const reviewersOnly = "Only a reviewer of this project can accept or reject proposals.";
const membersOnly = "Only members of this project can propose changes to it.";

const ownerOnly = "Only the project's owner can do that.";
const alreadyReviewed = "This proposal has already been reviewed.";

const groupErrors = {
  INVALID_REQUEST: "A group needs a name.",
  CONFLICT: "A group with that name already exists.",
  NOT_FOUND: "That group no longer exists.",
  FORBIDDEN: "Only members of this project can change its groups.",
};

const ownSessionOnly = "Only the person who recorded this session can change it.";
const goneSession = "That session no longer exists.";

const messages: Record<string, Record<string, string>> = {
  "/projects/sessions": { FORBIDDEN: "Only members of this project can see sessions saved in it.", NOT_FOUND: "That project doesn't exist." },
  "/sessions/graph": { FORBIDDEN: "Only the person who recorded this session can review it.", NOT_FOUND: goneSession },
  "/sessions/remove-page": { FORBIDDEN: ownSessionOnly, NOT_FOUND: "That page is no longer in this session." },
  "/sessions/add-connection": {
    FORBIDDEN: ownSessionOnly,
    NOT_FOUND: "One of those pages is no longer in this session.",
    CONFLICT: "Those pages are already connected that way.",
  },
  "/sessions/remove-connection": { FORBIDDEN: ownSessionOnly, NOT_FOUND: "That connection is no longer in this session." },
  "/projects/contributions/submit": {
    FORBIDDEN: membersOnly,
    CONFLICT: "Save the session in the extension before proposing it.",
    NOT_FOUND: "That project or session no longer exists.",
  },
  "/projects/groups/create": groupErrors,
  "/projects/groups/rename": groupErrors,
  "/projects/groups/remove": groupErrors,
  "/projects/groups/assign": { ...groupErrors, NOT_FOUND: "That group or source no longer exists." },
  "/projects/groups/unassign": { ...groupErrors, CONFLICT: "That source isn't in a group." },
  "/projects/invite": {
    NOT_FOUND: "Nobody has that username.",
    CONFLICT: "That person is already a member or already invited.",
    FORBIDDEN: "Only the project's owner can invite people.",
    INVALID_REQUEST: "Type a username first.",
  },
  "/invitations/accept": { NOT_FOUND: "That invitation is no longer open." },
  "/invitations/decline": { NOT_FOUND: "That invitation is no longer open." },
  "/projects/reviewers/grant": { FORBIDDEN: ownerOnly, CONFLICT: "That member already reviews." },
  "/projects/reviewers/revoke": { FORBIDDEN: ownerOnly, CONFLICT: "The owner always reviews." },
  "/projects/members/remove": { FORBIDDEN: ownerOnly, CONFLICT: "The owner can't be removed." },
  "/projects/create": { INVALID_REQUEST: "A project needs a name." },
  "/projects/graph": {
    FORBIDDEN: "Only members of this project can see its research graph.",
    NOT_FOUND: "That project doesn't exist.",
  },
  "/projects/contributions/submit-source-note": {
    FORBIDDEN: membersOnly,
    INVALID_REQUEST: "Write a note first.",
    NOT_FOUND: "That source is no longer in the graph.",
  },
  "/projects/contributions/submit-source-removal": { FORBIDDEN: membersOnly, NOT_FOUND: "That source is no longer in the graph." },
  "/projects/contributions/submit-note-removal": { FORBIDDEN: membersOnly, NOT_FOUND: "That note is no longer in the graph." },
  "/projects/contributions/accept": {
    FORBIDDEN: reviewersOnly,
    CONFLICT: alreadyReviewed,
    NOT_FOUND: "What this proposal changes is no longer in the graph. Reject the proposal instead.",
  },
  "/projects/contributions/submit-source-removal-in-batch": { FORBIDDEN: membersOnly, NOT_FOUND: "That source is no longer in the graph." },
  "/projects/contributions/reject": { FORBIDDEN: reviewersOnly, CONFLICT: alreadyReviewed, NOT_FOUND: "That proposal no longer exists." },
};

/** The sentence to show when the endpoint at `path` returns `error`. */
export function messageFor(path: string, error: string): string {
  const fallback = error === "NOT_FOUND" ? "That isn't available." : "Something went wrong. Try again.";
  return messages[path]?.[error] ?? fallback;
}
