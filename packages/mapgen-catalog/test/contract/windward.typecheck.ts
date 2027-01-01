import type { MapHostSetup } from "@civ7/mapgen-catalog/factory";
import definition, { windward } from "../fixtures/windward.js";
import staged, { core } from "../fixtures/windward-staged.js";

declare const facts: MapHostSetup;
const east = definition.preset({}, { wind: "east" });
const program = definition.select(east).compile(facts);
const direction: "west" | "east" = program.settings.wind;
void direction;
// @ts-expect-error Windward only admits its two authored directions.
definition.preset({}, { wind: "north" });
windward.compile(program.plan.setup, { wind: "east" });
// @ts-expect-error An imported settings object must supply wind.
windward.compile(program.plan.setup, {});
// @ts-expect-error This recipe has no Heartlands continental selection control.
definition.preset({}, { anchor: "auto" });
type World = ReturnType<typeof program.run>;
declare const world: World;
const rainfall: number = world.rain.water[0];
void rainfall;
// @ts-expect-error No forecast is declared by this map.
world.forecast;

const settings = staged.recipe.defaults;
const resolved = core.compileConfig(program.plan.setup, settings).atmosphere["rain-shadow"];
const selected = staged.select().compile(facts);
declare const promoted: ReturnType<typeof selected.run>;
const view: World = promoted;
void view;
type Rainfall = typeof resolved.rainfall;
const rates = { base: 0.09, lift: 0.74 };
const summer: Rainfall = { strategy: "seasonal", config: { ...rates, reverseShare: 0.25 } };
void summer;
// @ts-expect-error The seasonal strategy requires the share from the reverse wind.
const incomplete: Rainfall = { strategy: "seasonal", config: rates };
void incomplete;
staged.recipe.compile(program.plan.setup, {
  ...settings,
  // @ts-expect-error A complete staged file needs its knobs and its operation selection.
  atmosphere: { knobs: { persistence: 2 } },
});
// @ts-expect-error The compact file cannot configure the staged operation.
staged.recipe.compile(program.plan.setup, { wind: "east" });
// @ts-expect-error Projection results are still read-only grid values.
view.rain.water.fill(0);
const wrongSink: NonNullable<Parameters<typeof selected.run>[1]> = {
  // @ts-expect-error The host receives a game proposal, never the raw fields.
  applyEffect(_world: World) {},
};
void wrongSink;
