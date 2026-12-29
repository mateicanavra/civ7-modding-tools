import type { Git } from "../../../operations.js";
import { subtreeClearConfig } from "../../../subtree-clear-config.js";
export default (git: Git) =>
  subtreeClearConfig(git, {
    id: "git:subtree:clear",
    domain: "git",
    summary: "Delete all stored git subtree configurations",
  });
