import type { Git } from "../../../operations.js";
import { subtreeRemoveConfig } from "../../../subtree-remove-config.js";
export default (git: Git) =>
  subtreeRemoveConfig(git, {
    id: "git:subtree:remove",
    domain: "git",
    summary: "Remove a stored git subtree configuration",
    description: "Delete config for a slug or repo URL.",
  });
