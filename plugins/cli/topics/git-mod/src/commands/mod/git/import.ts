import type { Git } from "../../../operations.js";
import { subtreeImport } from "../../../subtree-import.js";
export default (git: Git) =>
  subtreeImport(git, {
    id: "mod:git:import",
    domain: "mod",
    summary: "Import a remote mod repository under mods/<slug>",
    description: "Preserve history by adding the remote as a subtree under mods/<slug>.",
    aliases: ["link:import"],
  });
