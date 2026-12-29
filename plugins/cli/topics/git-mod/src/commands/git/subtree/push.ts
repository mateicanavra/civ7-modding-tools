import type { Git } from "../../../operations.js";
import { subtreePush } from "../../../subtree-push.js";
export default (git: Git) =>
  subtreePush(git, {
    id: "git:subtree:push",
    domain: "git",
    summary: "Push a subtree to its configured remote",
    description: "Push local subtree changes back to the remote repository.",
  });
