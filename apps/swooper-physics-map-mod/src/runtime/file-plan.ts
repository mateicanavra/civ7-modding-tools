import {
  type CatalogRevision,
  STUDIO_CATALOG_DIRECTORY,
  STUDIO_RUN_MOD_ID,
} from "@civ7/studio-run-workspace";

/** The first-use companion has its own build output, separate from either catalog. */
export const studioMapStaging = {
  directory: "dist/studio-map",
  selection: { mode: "studio-map", modId: STUDIO_RUN_MOD_ID },
} as const;

/** An unselected Studio build is inspectable, but does not authorize an install. */
export function savedMapRevision(
  configId: string | undefined,
  sourceSha256: string | undefined
): CatalogRevision | null {
  if (configId === undefined && sourceSha256 === undefined) return null;
  if (!configId || !sourceSha256 || !/^[a-f0-9]{64}$/.test(sourceSha256)) {
    throw new Error("Expected a saved map ID and source SHA-256.");
  }
  return { configId, sourceSha256 };
}

/** Nx assigns independent output trees to the ordinary release and the saved catalog. */
export function catalogStagingDirectory(studioDeploy: boolean): string {
  return studioDeploy ? STUDIO_CATALOG_DIRECTORY : "dist/mod";
}
