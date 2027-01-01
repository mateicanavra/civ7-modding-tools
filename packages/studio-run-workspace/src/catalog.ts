import { Type } from "typebox";
import { Value } from "typebox/value";

/** Stable installation directory, distinct from the game-facing module ID. */
export const SWOOPER_PHYSICS_MOD_ID = "mod-swooper-maps";

/** Producer output relative to the Swooper release app, never a client-selected path. */
export const STUDIO_CATALOG_DIRECTORY = "dist/studio-deploy";

/** Identity of the serialized source selected for a saved catalog build. */
export type CatalogRevision = Readonly<{ configId: string; sourceSha256: string }>;

const inventorySchema = Type.Object({
  modId: Type.Literal(SWOOPER_PHYSICS_MOD_ID),
  mode: Type.Union([Type.Literal("studio"), Type.Literal("release")]),
  saved: Type.Union([
    Type.Null(),
    Type.Object({
      configId: Type.String({ minLength: 1 }),
      sourceSha256: Type.String({ pattern: "^[a-f0-9]{64}$" }),
    }),
  ]),
  files: Type.Array(Type.Object({ path: Type.String(), sha256: Type.String() })),
});

/** Compare the producer's inventory with the request before the installer verifies the tree. */
export function catalogInstallPlan(inventory: unknown, saved: CatalogRevision | null) {
  if (!Value.Check(inventorySchema, inventory)) throw new Error("Invalid catalog inventory.");
  if (
    inventory.mode !== (saved ? "studio" : "release") ||
    inventory.saved?.configId !== saved?.configId ||
    inventory.saved?.sourceSha256 !== saved?.sourceSha256
  ) {
    throw new Error("The built catalog does not match the requested deployment.");
  }
  return { modId: SWOOPER_PHYSICS_MOD_ID, expectedFiles: inventory.files };
}
