import type { Git } from "../../../operations.js";
import { subtreeListConfig } from "../../../subtree-list-config.js";
export default (git: Git) =>
  subtreeListConfig(git, {
    id: "git:subtree:list",
    domain: "git",
    summary: "List stored git subtree configurations",
  });
