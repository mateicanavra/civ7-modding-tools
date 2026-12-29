import type { Git } from "../../../operations.js";
import { subtreeConfigRemote } from "../../../subtree-config-remote.js";
export default (git: Git) =>
  subtreeConfigRemote(git, {
    id: "git:subtree:update",
    domain: "git",
    summary: "Configure the remote for a git subtree",
    description: "Add or update the git remote for a subtree.",
  });
