import { defineCliTopicPlugin } from "@habitat-ai/sdk/plugins/cli";
import GitSubtreeClear from "./commands/git/subtree/clear.js";
import GitSubtreeImport from "./commands/git/subtree/import.js";
import GitSubtreeList from "./commands/git/subtree/list.js";
import GitSubtreePull from "./commands/git/subtree/pull.js";
import GitSubtreePush from "./commands/git/subtree/push.js";
import GitSubtreeRemove from "./commands/git/subtree/remove.js";
import GitSubtreeSetup from "./commands/git/subtree/setup.js";
import GitSubtreeStatus from "./commands/git/subtree/status.js";
import GitSubtreeUpdate from "./commands/git/subtree/update.js";
import ModGitClear from "./commands/mod/git/clear.js";
import ModGitImport from "./commands/mod/git/import.js";
import ModGitList from "./commands/mod/git/list.js";
import ModGitPull from "./commands/mod/git/pull.js";
import ModGitPush from "./commands/mod/git/push.js";
import ModGitRemove from "./commands/mod/git/remove.js";
import ModGitSetup from "./commands/mod/git/setup.js";
import ModGitStatus from "./commands/mod/git/status.js";
import ModGitUpdate from "./commands/mod/git/update.js";
import ModManageDeploy from "./commands/mod/manage/deploy.js";
import ModManageList from "./commands/mod/manage/list.js";
import type { Git, LocalMods } from "./operations.js";
import { services } from "./services.js";
export function gitModTopic(git: Git, mods: LocalMods) {
  return defineCliTopicPlugin({
    capability: "git-mod",
    services,
    commands: [
      GitSubtreeClear(git),
      GitSubtreeImport(git),
      GitSubtreeList(git),
      GitSubtreePull(git),
      GitSubtreePush(git),
      GitSubtreeRemove(git),
      GitSubtreeSetup(git),
      GitSubtreeStatus(git),
      GitSubtreeUpdate(git),
      ModGitClear(git),
      ModGitImport(git),
      ModGitList(git),
      ModGitPull(git),
      ModGitPush(git),
      ModGitRemove(git),
      ModGitSetup(git),
      ModGitStatus(git),
      ModGitUpdate(git),
      ModManageDeploy(mods),
      ModManageList(mods),
    ],
  });
}
