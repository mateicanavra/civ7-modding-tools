import type { Git } from "../../../operations.js";
import { subtreeImport } from "../../../subtree-import.js";
export default (git: Git) =>
  subtreeImport(git, {
    id: "git:subtree:setup",
    domain: "git",
    summary: "Configure and import a repository into a subtree",
    description: "Adds the remote and imports the repository under a prefix.",
  });
