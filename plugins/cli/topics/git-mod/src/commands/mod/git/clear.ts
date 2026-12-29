import type { Git } from "../../../operations.js";
import { subtreeClearConfig } from "../../../subtree-clear-config.js";
export default (git: Git) =>
  subtreeClearConfig(git, {
    id: "mod:git:clear",
    domain: "mod",
    summary: "Delete all stored mod subtree configurations",
    aliases: ["link:clear"],
  });
