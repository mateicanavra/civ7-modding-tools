import { MapEligibilityEvidence, MapSelectionEvidence } from "@civ7/controller-wire/values";
import { Check } from "typebox/value";
import type { Document } from "../../../../base.js";

type Bindings = ReturnType<NonNullable<Document["selection"]>>;

function selection(bindings: Bindings, desiredScript?: string) {
  const { UI, GameSetup, Configuration } = bindings;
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
  let matchingChoiceCount = 0;
  let validChoiceCount = 0;
  if (desiredScript !== undefined) {
    const choices = parameter.domain?.possibleValues;
    const valid = bindings.GameSetupDomainValueInvalidReason?.Valid;
    if (!choices || typeof choices !== "object") return;
    for (const choice of choices) {
      const value = choice.value;
      if (typeof value !== "string" || !value.trim()) return;
      if (value !== desiredScript) continue;
      const reason = choice.invalidReason;
      if (typeof reason !== "number" || !Number.isSafeInteger(reason) || reason < 0) return;
      matchingChoiceCount++;
      // The selected Map value and the candidate share the domain validity enum.
      if (valid !== selected.invalidReason) return;
      if (reason === valid) validChoiceCount++;
    }
  }
  return { script, matchingChoiceCount, validChoiceCount };
}

/** Menu choices can filter rows across domains. Count exact File matches before any filtering. */
function sample(document: Document, current: () => Document | undefined, desiredScript?: string) {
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
    const selected = selection(before, desiredScript);
    if (!selected) return;
    const fileToCount = desiredScript ?? selected.script;

    const rows = before.Database.query("config", "SELECT Domain, File, WorldBuilderOnly FROM Maps");
    if (!rows || typeof rows !== "object") return;
    if (!(Symbol.iterator in rows) && (!Number.isSafeInteger(rows.length) || rows.length < 0))
      return;
    let rowCount = 0;
    let matchingRowCount = 0;
    let standardRowCount = 0;
    // A native iterator may reuse its row object. Read File before advancing it.
    const source = Symbol.iterator in rows ? rows : Array.from(rows);
    for (const row of source) {
      const file = row.File;
      if (typeof file !== "string" || !file.trim()) return;
      rowCount++;
      if (file !== fileToCount) continue;
      matchingRowCount++;
      if (desiredScript !== undefined) {
        const { Domain, WorldBuilderOnly } = row;
        if (typeof Domain !== "string" || !Domain.trim() || typeof WorldBuilderOnly !== "boolean")
          return;
        if (Domain === "StandardMaps" && !WorldBuilderOnly) standardRowCount++;
      }
    }

    const after = document.selection?.();
    if (
      !after ||
      after.Database !== before.Database ||
      after.GameSetup !== before.GameSetup ||
      after.Configuration !== before.Configuration ||
      after.UI !== before.UI
    )
      return;
    const confirmed = selection(after, desiredScript);
    if (
      confirmed?.script !== selected.script ||
      confirmed.matchingChoiceCount !== selected.matchingChoiceCount ||
      confirmed.validChoiceCount !== selected.validChoiceCount ||
      after.Database.changes("config") !== changes ||
      after.GameSetup.currentRevision !== revision
    )
      return;
    const latest = current();
    if (latest?.realm !== "shell" || latest.boot !== document.boot) return;
    return { ...selected, rowCount, matchingRowCount, standardRowCount };
  } catch {
    return;
  }
}

export function mapSelection(
  document: Document,
  current: () => Document | undefined
): MapSelectionEvidence | undefined {
  const read = sample(document, current);
  if (!read) return;
  const evidence = {
    mapScript: read.script,
    rowCount: read.rowCount,
    matchingRowCount: read.matchingRowCount,
  };
  if (Check(MapSelectionEvidence, evidence)) return evidence;
}

export function mapEligibility(
  document: Document,
  current: () => Document | undefined,
  desiredScript: string
): MapEligibilityEvidence | undefined {
  const read = sample(document, current, desiredScript);
  if (!read) return;
  const { script, validChoiceCount, ...counts } = read;
  const evidence = {
    selectedScript: script,
    desiredScript,
    ...counts,
    eligibleChoiceCount: counts.standardRowCount === 1 ? validChoiceCount : 0,
  };
  if (Check(MapEligibilityEvidence, evidence)) return evidence;
}
