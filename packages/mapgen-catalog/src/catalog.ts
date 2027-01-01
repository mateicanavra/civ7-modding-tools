import { type MapConfigEnvelope, snapshotMapConfigEnvelope } from "@civ7/mapgen-config";
import type { RecipeDag } from "@civ7/mapgen-core/authoring/recipe-dag";
import type { StudioDraftSetup } from "@civ7/mapgen-game/setup";
import type { XSchema } from "typebox/schema";

type AuthoringStep = Readonly<{
  stepId: string;
  fullStepId: string;
  stepLabel: string;
  settingsPaths: readonly (readonly string[])[];
}>;

/** Author-provided controls, presets and graph, independent of the executable model. */
export type MapMetadata = Readonly<{
  id: string;
  label: string;
  configSchema: XSchema;
  defaultCanonicalConfig: MapConfigEnvelope;
  catalogConfigs: readonly MapConfigEnvelope[];
  draft?: StudioDraftSetup;
  uiMeta: Readonly<{
    namespace: string;
    recipeId: string;
    stages: readonly Readonly<{
      stageId: string;
      stageLabel: string;
      steps: readonly AuthoringStep[];
    }>[];
  }>;
  layerHints?: Readonly<{
    preferredDataTypeKey?: string;
    /** Data type keys to show first in Explore. Diagnostics still include every measured field. */
    comparisonOrder?: readonly string[];
    overlays?: readonly Readonly<{
      id: string;
      primaryDataTypeKey: string;
      overlayDataTypeKey: string;
      label: string;
    }>[];
    studies?: readonly string[];
  }>;
  loadDag: () => Promise<RecipeDag>;
  admitCanonicalConfig: (config: MapConfigEnvelope) => MapConfigEnvelope;
}>;

/** Recipes and their named maps are different identities: one recipe can ship many maps. */
export function catalogOf<Entry extends MapMetadata>(registrations: readonly Entry[]) {
  const recipes = new Map<string, Entry>();
  const maps = new Map<string, MapConfigEnvelope>();

  function get(recipeId: string): Entry {
    const entry = recipes.get(recipeId);
    if (!entry) throw new Error(`Unknown map recipe: ${recipeId}`);
    return entry;
  }

  function admit(input: unknown): MapConfigEnvelope {
    const snapshot = snapshotMapConfigEnvelope(input);
    if (!snapshot) throw new TypeError("Expected a complete map configuration.");
    get(snapshot.recipe).admitCanonicalConfig(snapshot);
    return snapshot;
  }

  function choice(mapId: string): MapConfigEnvelope {
    const envelope = maps.get(mapId);
    if (!envelope) throw new Error(`Unknown map: ${mapId}`);
    return envelope;
  }

  for (const entry of registrations) {
    const { id } = entry;
    if (recipes.has(id)) throw new Error(`Duplicate map recipe: ${id}`);
    if (id !== entry.uiMeta.recipeId || id !== entry.defaultCanonicalConfig.recipe) {
      throw new Error(`Inconsistent recipe identity: ${id}`);
    }
    // A recipe's editing default is not an extra map in the game menu.
    recipes.set(id, entry);
    const defaultCanonicalConfig = admit(entry.defaultCanonicalConfig);
    const catalogConfigs = entry.catalogConfigs.map((config) => {
      if (config.recipe !== id) throw new Error(`Map ${config.id} belongs to another recipe.`);
      if (maps.has(config.id)) throw new Error(`Duplicate map choice: ${config.id}`);
      const snapshot = admit(config);
      maps.set(snapshot.id, snapshot);
      return snapshot;
    });
    recipes.set(
      id,
      Object.freeze({
        ...entry,
        defaultCanonicalConfig,
        catalogConfigs: Object.freeze(catalogConfigs),
      })
    );
  }
  return Object.freeze({
    entries: Object.freeze([...recipes.values()]),
    choices: Object.freeze([...maps.values()]),
    find: (recipeId: string) => recipes.get(recipeId),
    get,
    choice,
    admit,
  });
}
