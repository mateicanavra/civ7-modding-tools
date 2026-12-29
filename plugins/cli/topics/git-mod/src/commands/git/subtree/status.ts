import type { Git } from "../../../operations.js";
import { subtreeStatus } from "../../../subtree-status.js";
export default (git: Git) =>
  subtreeStatus(git, {
    id: "git:subtree:status",
    domain: "git",
    summary: "Show git subtree status",
    description: "Displays push configuration for the subtree's remote.",
  });
