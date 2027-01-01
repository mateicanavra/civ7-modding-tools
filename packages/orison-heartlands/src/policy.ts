import {
  CIV7_BROWSER_TABLES_V0 as browser,
  CIV7_POLICY_TABLES_V1 as policy,
} from "@civ7/map-policy";

// This preview describes static suitability only. Do not infer runtime IDs or live budgets.
function symbols(table: Readonly<Record<string, number>>) {
  return new Map(
    Object.entries(table).map(([name, id]) => [id, name.slice(name.indexOf("_") + 1)])
  );
}
const terrains = symbols(browser.terrainTypeIndices),
  biomes = symbols(browser.biomeGlobals),
  features = symbols(browser.featureTypes);
const byName = new Map(Object.entries(policy.resourceRows).map(([id, r]) => [r.type, Number(id)]));
const preferences = ["biomes", "terrains", "featureClasses", "rivers", "adjacentToCoasts"] as const;

/** Combine sampled budgets with published resource suitability, minima and civilization biases. */
export function forecastPolicy(names: readonly string[], budget: Readonly<Record<string, number>>) {
  const goods = Object.entries(budget).map(([name, count], id) => {
    const key = byName.get(name);
    if (key === undefined || !Number.isSafeInteger(count) || count < 0)
      throw Error("Invalid forecast budget for " + name);
    const slots = new Set<string>();
    for (const [b, t, f, w] of policy.resourceValidPlacementRows[key] ?? []) {
      if (w <= 0) continue;
      if (!terrains.has(t) || !biomes.has(b) || (!features.has(f) && f !== -1))
        throw Error("Unmapped resource group " + [b, t, f]);
      slots.add([terrains.get(t), biomes.get(b), features.get(f) ?? ""].join(":"));
    }
    return {
      name,
      id,
      count,
      minimum: policy.resourceRows[key].minimumPerLandmass,
      slots: [...slots],
    };
  });
  const needs = names.map((name) =>
    preferences.flatMap((k) =>
      policy.startBias[k]
        .filter((r) => r.civilizationType === "CIVILIZATION_" + name && !r.leaderType)
        .map((r): [string, number] => [
          "value" in r ? String(r.value) : k === "rivers" ? "river" : "harbor",
          r.score,
        ])
    )
  );
  return { goods, needs, names };
}
