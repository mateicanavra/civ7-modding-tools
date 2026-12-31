import type { Civ7SetupCatalogOption } from "./api";
import { labelForCiv7SetupValue } from "./setupConfig";

/** Keeps a selected value representable even when the current catalog no longer contains it. */
export function ensureSelectOption(
  options: ReadonlyArray<{ value: string; label: string }>,
  value: unknown
): ReadonlyArray<{ value: string; label: string }> {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    options.some((option) => option.value === value)
  )
    return options;
  return [{ value, label: labelForCiv7SetupValue(value) }, ...options];
}

/** Merges option sources by value while preserving the first source's label and order. */
export function mergeSelectOptions(
  ...groups: ReadonlyArray<ReadonlyArray<{ value: string; label: string }>>
): ReadonlyArray<{ value: string; label: string }> {
  const seen = new Set<string>();
  const out: Array<{ value: string; label: string }> = [];
  for (const group of groups) {
    for (const option of group) {
      if (!option.value && seen.has(option.value)) continue;
      if (option.value && seen.has(option.value)) continue;
      seen.add(option.value);
      out.push(option);
    }
  }
  return out;
}

/** Projects a setup catalog group into normalized selector options. */
export function setupCatalogOptions(
  options: ReadonlyArray<Civ7SetupCatalogOption> | undefined
): ReadonlyArray<{ value: string; label: string }> {
  return (options ?? []).map((option) => ({ value: option.value, label: option.label }));
}
