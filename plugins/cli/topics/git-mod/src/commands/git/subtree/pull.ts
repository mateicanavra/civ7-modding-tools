import type { Git } from "../../../operations.js";
import { subtreePull } from "../../../subtree-pull.js";
export default (git: Git) =>
  subtreePull(git, {
    id: "git:subtree:pull",
    domain: "git",
    summary: "Pull remote changes into a subtree",
    description: "Fetch and merge updates from the remote repository into the local subtree.",
  });
