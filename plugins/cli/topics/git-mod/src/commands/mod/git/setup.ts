import type { Git } from "../../../operations.js";
import { subtreeImport } from "../../../subtree-import.js";
export default (git: Git) =>
  subtreeImport(git, {
    id: "mod:git:setup",
    domain: "mod",
    summary: "Configure and import a mod in one step",
    description: "Adds the remote and imports the repository into mods/<slug>.",
    aliases: ["link:setup"],
  });
