import type { Git } from "../../../operations.js";
import { subtreeRemoveConfig } from "../../../subtree-remove-config.js";
export default (git: Git) =>
  subtreeRemoveConfig(git, {
    id: "mod:git:remove",
    domain: "mod",
    summary: "Remove a stored mod subtree configuration",
    description: "Delete config for a slug or repo URL.",
    aliases: ["link:remove"],
  });
