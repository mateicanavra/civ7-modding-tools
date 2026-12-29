import type { Git } from "../../../operations.js";
import { subtreeStatus } from "../../../subtree-status.js";
export default (git: Git) =>
  subtreeStatus(git, {
    id: "mod:git:status",
    domain: "mod",
    summary: "Show git subtree status for a mod",
    description: "Displays repository and remote information for mods/<slug>.",
    aliases: ["link:status"],
  });
