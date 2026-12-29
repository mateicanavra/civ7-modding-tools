import type { MapConfigId } from "@swooper/mapgen-config";
import type { TSchema } from "typebox";
import { fileNameForConfigId, type ValidatedMapConfig, validateCanonicalMapConfig } from "../configs/canonical.js";

/**
 * Admits one catalog envelope under its declared map identity. The generator derives the
 * corresponding filename, while canonical admission proves that the envelope id agrees.
 */
export function admitMapConfigCatalogConfig(args: {
  configId: MapConfigId;
  canonicalConfig: unknown;
  recipeSchema?: TSchema;
}): ValidatedMapConfig {
  return validateCanonicalMapConfig({
    fileName: fileNameForConfigId(args.configId),
    raw: args.canonicalConfig,
    recipeSchema: args.recipeSchema,
  });
}
