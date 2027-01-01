import { catalog, provenance } from "@civ7/game-api";

// @ts-expect-error Reading metadata must not activate a UI realm.
type ShellTag = HTMLElementTagNameMap["fxs-button"];
// @ts-expect-error Loading belongs to App UI, outside the metadata entry.
type LoadingState = typeof Loading.isLoaded;
// @ts-expect-error Generated files are private behind the package exports.
type PrivateCatalog = typeof import("@civ7/game-api/src/catalog.js");

const catalogSchemaVersion: number = catalog.schemaVersion;
const provenanceSchemaVersion: number = provenance.schemaVersion;
void [catalogSchemaVersion, provenanceSchemaVersion];
