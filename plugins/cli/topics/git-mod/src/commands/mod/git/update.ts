import type { Git } from "../../../operations.js";
import { subtreeConfigRemote } from "../../../subtree-config-remote.js";
export default (git: Git) =>
  subtreeConfigRemote(git, {
    id: "mod:git:update",
    domain: "mod",
    summary: "Create or update the remote configuration for a mod subtree",
    description: "Add or update the git remote used by mods/<slug>.",
    aliases: ["link:update"],
  });
