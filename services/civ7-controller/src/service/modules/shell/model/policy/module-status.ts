import { ModuleStatusEvidence } from "@civ7/controller-wire/values";
import { Check } from "typebox/value";
import type { Document } from "../../../../base.js";

type Bindings = ReturnType<NonNullable<Document["modules"]>>;

// Bound the indexed scan like the shell probe. This is a reader limit.
const maxConfigured = 4096;

function sample(bindings: Bindings, moduleIds: readonly string[]) {
  const { UI, Configuration, Modding, GameModeTypes } = bindings;
  if (UI?.isInShell() !== true || UI.isInGame() !== false || UI.isInLoading() !== false) return;
  const game = Configuration?.getGame();
  const mode = GameModeTypes?.SINGLEPLAYER;
  if (
    !game ||
    !Modding ||
    typeof mode !== "number" ||
    !Number.isSafeInteger(mode) ||
    game.gameMode !== mode ||
    game.isAnyMultiplayer !== false ||
    game.isSavedGame !== false
  )
    return;

  const configured = game.enabledModCount;
  if (typeof game.getEnabledModId !== "function" || typeof Modding.getModInfo !== "function")
    return;
  if (
    typeof configured !== "number" ||
    !Number.isSafeInteger(configured) ||
    configured < 0 ||
    configured > maxConfigured
  )
    return;
  const rows = moduleIds.map((moduleId) => ({
    moduleId,
    configuredCount: 0,
    installedCount: 0,
    enabledCount: 0,
    activeCount: 0,
  }));
  const byId = new Map(rows.map((row) => [row.moduleId, row]));
  function match(id: unknown) {
    if (typeof id !== "string" || !id.trim()) throw new Error("Missing native module ID");
    return byId.get(id);
  }
  for (let i = 0; i < configured; i++) {
    const row = match(game.getEnabledModId(i));
    if (row) row.configuredCount++;
  }
  const installed = Modding.getInstalledMods();
  if (!Array.isArray(installed)) return;
  for (const mod of installed) {
    const row = match(mod.id);
    if (!row) continue;
    const enabled = mod.enabled;
    if (typeof enabled !== "boolean") return;
    row.installedCount++;
    if (enabled) row.enabledCount++;
  }
  // A shell can have an empty active list even when a module is enabled and configured.
  const active = Modding.getActiveMods();
  if (!Array.isArray(active)) return;
  for (const handle of active) {
    const row = match(Modding.getModInfo(handle).id);
    if (row) row.activeCount++;
  }
  return rows;
}

export function moduleStatus(
  document: Document,
  current: () => Document | undefined,
  moduleIds: readonly string[]
): ModuleStatusEvidence | undefined {
  try {
    const before = document.modules?.();
    const revision = before?.GameSetup?.currentRevision;
    if (!before || typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 0)
      return;
    const first = sample(before, moduleIds);
    if (!first) return;
    const after = document.modules?.();
    if (
      !after ||
      before.UI !== after.UI ||
      before.Configuration !== after.Configuration ||
      before.Modding !== after.Modding ||
      before.GameSetup !== after.GameSetup ||
      before.GameModeTypes !== after.GameModeTypes
    )
      return;
    const second = sample(after, moduleIds);
    if (
      !second ||
      after.GameSetup?.currentRevision !== revision ||
      first.some(
        (row, i) =>
          row.configuredCount !== second[i].configuredCount ||
          row.installedCount !== second[i].installedCount ||
          row.enabledCount !== second[i].enabledCount ||
          row.activeCount !== second[i].activeCount
      )
    )
      return;
    const latest = current();
    if (
      latest?.realm === "shell" &&
      latest.boot === document.boot &&
      Check(ModuleStatusEvidence, second)
    )
      return second;
  } catch {
    return;
  }
}
