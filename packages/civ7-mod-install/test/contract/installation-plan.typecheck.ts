import {
  type ModFile,
  type ModInstallationPlan,
  planModInstallation,
  type VerifiedModTree,
} from "@civ7/mod-install";

declare const supplied: readonly ModFile[];
const plan: ModInstallationPlan = planModInstallation({ modId: "example", files: supplied });
const matches: boolean = plan.matches(supplied);
// @ts-expect-error A comparison cannot use paths alone.
plan.matches([{ path: "mod.modinfo" }]);
const verified: VerifiedModTree = plan.verifyStaged(supplied);
const copied: number = verified.filesCopied;
// @ts-expect-error Staging cannot claim an installed path.
verified.targetDir;

// @ts-expect-error File names without byte evidence cannot authorize replacement.
plan.verifyStaged([{ path: "mod.modinfo" }]);
// @ts-expect-error The caller cannot redirect an accepted plan.
plan.modId = "somewhere-else";
