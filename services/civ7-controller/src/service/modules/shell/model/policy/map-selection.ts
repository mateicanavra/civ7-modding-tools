import { MapSelectionEvidence } from "@civ7/controller-wire/values";
import { Check } from "typebox/value";
import type { Document } from "../../../../base.js";

type Bindings = ReturnType<NonNullable<Document["selection"]>>;

function selectedScript({ UI, GameSetup, Configuration }: Bindings) {
  if (UI?.isInShell() !== true || UI.isInGame() !== false || UI.isInLoading() !== false) return;
  const parameter = GameSetup?.findGameParameter("Map");
  const selected = parameter?.value;
  const script = Configuration?.getMap().script;
  if (
    parameter?.invalidReason !== 0 ||
    selected?.invalidReason !== 0 ||
    typeof script !== "string" ||
    !script.trim() ||
    script !== selected.value
  )
    return;
  return script;
}

/** Menu choices can filter rows across domains. Count exact File matches before any filtering. */
export function mapSelection(
  document: Document,
  current: () => Document | undefined
): MapSelectionEvidence | undefined {
  try {
    const before = document.selection?.();
    if (!before?.GameSetup || !before.Database) return;
    const revision = before.GameSetup.currentRevision;
    const changes = before.Database.changes("config");
    if (
      typeof revision !== "number" ||
      !Number.isSafeInteger(revision) ||
      revision < 0 ||
      typeof changes !== "number" ||
      !Number.isSafeInteger(changes) ||
      changes < 0
    )
      return;
    const mapScript = selectedScript(before);
    if (!mapScript) return;

    const rows = before.Database.query("config", "SELECT Domain, File, WorldBuilderOnly FROM Maps");
    if (!rows || typeof rows !== "object") return;
    if (!(Symbol.iterator in rows) && (!Number.isSafeInteger(rows.length) || rows.length < 0))
      return;
    let rowCount = 0;
    let matchingRowCount = 0;
    // A native iterator may reuse its row object. Read File before advancing it.
    const source = Symbol.iterator in rows ? rows : Array.from(rows);
    for (const row of source) {
      const file = row.File;
      if (typeof file !== "string" || !file.trim()) return;
      rowCount++;
      if (file === mapScript) matchingRowCount++;
    }

    const after = document.selection?.();
    if (
      !after ||
      after.Database !== before.Database ||
      after.GameSetup !== before.GameSetup ||
      after.Configuration !== before.Configuration ||
      after.UI !== before.UI ||
      selectedScript(after) !== mapScript ||
      after.Database.changes("config") !== changes ||
      after.GameSetup.currentRevision !== revision
    )
      return;
    const latest = current();
    if (latest?.realm !== "shell" || latest.boot !== document.boot) return;
    const evidence = { mapScript, rowCount, matchingRowCount };
    if (Check(MapSelectionEvidence, evidence)) return evidence;
  } catch {
    return;
  }
}
