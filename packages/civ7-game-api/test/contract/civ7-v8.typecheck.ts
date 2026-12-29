import type { catalog } from "@civ7/game-api/catalog";
import type { provenance } from "@civ7/game-api/provenance";

type Catalog = typeof catalog;
type Provenance = typeof provenance;
type SchemaVersions = [Catalog["schemaVersion"], Provenance["schemaVersion"]];
declare const schemaVersions: SchemaVersions;
void schemaVersions;
