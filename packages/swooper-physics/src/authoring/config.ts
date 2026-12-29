import type { MapConfigId } from "@civ7/mapgen-config";
import { admitMapConfigCatalogConfig } from "../maps/catalog/admission.js";
import { admitMapConfigCatalogIds, MAP_CONFIG_CATALOG_IDS } from "../maps/catalog/membership.js";
import { admitStandardMapConfig, type ValidatedMapConfig } from "../maps/configs/canonical.js";
import { shippedConfigSources } from "../maps/configs/shipped.js";
import { STANDARD_RECIPE_CONFIG_SCHEMA } from "../recipes/standard/artifacts.js";

/** Canonical source text and identity for one admitted authored map configuration. */
export type SerializedSwooperMapConfig = Readonly<{
  configId: MapConfigId;
  content: string;
}>;

/**
 * Projects the authored catalog in membership order. A supplied source collection
 * is complete in its own right; never fill a missing entry from the shipped set.
 */
export function projectSwooperMapConfigCatalog({
  catalogConfigIds = MAP_CONFIG_CATALOG_IDS,
  configsById = new Map(Object.entries(shippedConfigSources)),
}: {
  catalogConfigIds?: unknown;
  configsById?: ReadonlyMap<MapConfigId, unknown>;
} = {}): readonly ValidatedMapConfig[] {
  const configIds = admitMapConfigCatalogIds(catalogConfigIds);
  if (configIds.length === 0) {
    throw new Error("Swooper map catalog must contain at least one canonical config.");
  }

  return Object.freeze(
    configIds.map((configId) => {
      if (!configsById.has(configId)) {
        throw new Error(`Catalog config was not supplied: ${configId}`);
      }
      return admitMapConfigCatalogConfig({
        configId,
        canonicalConfig: configsById.get(configId),
        recipeSchema: STANDARD_RECIPE_CONFIG_SCHEMA,
      });
    })
  );
}

/** Preserve release order and include the selected map exactly once for this deployment. */
export function selectSwooperDeployConfigIds(catalogConfigIds: unknown, configId: MapConfigId) {
  const ids = admitMapConfigCatalogIds(catalogConfigIds);
  return ids.includes(configId) ? ids : admitMapConfigCatalogIds([...ids, configId]);
}

/** Overlay one fresh save for this deployment only. Never mutate shipped membership. */
export function projectSwooperDeployCatalog(
  catalogConfigIds: unknown,
  saved: Readonly<{ configId: MapConfigId; value: unknown }>
): readonly ValidatedMapConfig[] {
  const configsById = new Map<MapConfigId, unknown>(Object.entries(shippedConfigSources));
  configsById.set(saved.configId, saved.value);
  return projectSwooperMapConfigCatalog({
    catalogConfigIds: selectSwooperDeployConfigIds(catalogConfigIds, saved.configId),
    configsById,
  });
}

/** Admits and serializes one complete authored map configuration without host effects. */
export function serializeSwooperMapConfig(value: unknown): SerializedSwooperMapConfig {
  const canonicalConfig = admitStandardMapConfig(value);
  return Object.freeze({
    configId: canonicalConfig.id,
    content: `${JSON.stringify(canonicalConfig, null, 2)}\n`,
  });
}
