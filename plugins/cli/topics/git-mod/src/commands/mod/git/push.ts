import type { Git } from "../../../operations.js";
import { subtreePush } from "../../../subtree-push.js";
export default (git: Git) =>
  subtreePush(git, {
    id: "mod:git:push",
    domain: "mod",
    summary: "Push mods/<slug> to its configured remote",
    description: "Push local mod subtree changes back to the mirror repository.",
    aliases: ["link:push"],
  });
