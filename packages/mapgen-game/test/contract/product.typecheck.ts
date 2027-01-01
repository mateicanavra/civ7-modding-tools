import type { MapSetupInput } from "@civ7/mapgen-core";
import type { RecipeBinding } from "@civ7/mapgen-core/authoring";
import type { Cell, MapDefinition, MapProduct, Proposal } from "@civ7/mapgen-game";
import { map } from "@civ7/mapgen-game";
import { register } from "@civ7/mapgen-game/loader";

declare const cell: Cell;
declare const product: MapProduct;
const minimal: Proposal = { cell: () => cell };
register(product);
declare const recipe: RecipeBinding<{ rain: number }, MapSetupInput, number, Proposal>;
const definition = map({
  ...product,
  recipe,
});
declare const foreign: RecipeBinding<{}, { custom: string }, number>;
// @ts-expect-error Custom recipe setup requires a projection from captured facts.
map({ ...product, recipe: foreign });
definition satisfies MapDefinition<{ rain: number }>;
definition.preset({}, { rain: 0 });
// @ts-expect-error Authored edits are typed by recipe controls.
definition.preset({}, { rain: "wet" });
// @ts-expect-error A product needs a tile projection.
const missing: Proposal = {};
void missing;
// @ts-expect-error Only symbolic portable terrain names are accepted.
const ordinal: Cell = { ...cell, terrain: 3 };
void ordinal;
// @ts-expect-error Native sentinels are not terrain.
const sentinel: Cell = { ...cell, terrain: "Unknown" };
void sentinel;
// @ts-expect-error HexMap can read NavRiver but cannot project it as base terrain.
const river: Cell = { ...cell, terrain: "NavRiver" };
void river;
const network: Proposal = {
  ...minimal,
  rivers: [{ plot: 5, receiver: 6, riverClass: "NAVIGABLE" }],
};
void network;
// @ts-expect-error The portable definition does not load a game module.
void import("@civ7/mapgen-game").then((m) => m.register);
