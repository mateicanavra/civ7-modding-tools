import type { Git } from "../../../operations.js";
import { subtreePull } from "../../../subtree-pull.js";
export default (git: Git) =>
  subtreePull(git, {
    id: "mod:git:pull",
    domain: "mod",
    summary: "Pull remote changes into mods/<slug>",
    description: "Fetch and merge updates from the mirror repository into the local mod subtree.",
    aliases: ["link:pull"],
  });
