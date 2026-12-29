import type { Git } from "../../../operations.js";
import { subtreeImport } from "../../../subtree-import.js";
export default (git: Git) =>
  subtreeImport(git, {
    id: "git:subtree:import",
    domain: "git",
    summary: "Import a remote repository into a local subtree",
    description: "Preserve history by importing a remote repository under a prefix.",
  });
