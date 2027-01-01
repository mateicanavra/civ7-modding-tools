import {
  type CatalogRevision,
  STUDIO_CATALOG_DIRECTORY,
  SWOOPER_PHYSICS_MOD_ID,
} from "@civ7/studio-run-workspace";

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
  return studioDeploy ? STUDIO_CATALOG_DIRECTORY : "dist/swooper";
}

/** Bind the installed Swooper identity to either the shipped catalog or a specific saved revision. */
export function catalogSelection(studio: boolean, saved: CatalogRevision | null) {
  return { modId: SWOOPER_PHYSICS_MOD_ID, mode: studio ? "studio" : "release", saved } as const;
}
