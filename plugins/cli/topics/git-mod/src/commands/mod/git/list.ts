import type { Git } from "../../../operations.js";
import { subtreeListConfig } from "../../../subtree-list-config.js";
export default (git: Git) =>
  subtreeListConfig(git, {
    id: "mod:git:list",
    domain: "mod",
    summary: "List stored mod subtree configurations",
    aliases: ["link:list"],
  });
