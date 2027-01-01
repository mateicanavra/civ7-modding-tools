import { activeRecipeRootInternal, type MapContext } from "@mapgen/core/map-context.js";
import type { MapSetup } from "@mapgen/core/map-setup.js";
import { classifyThenable, containThenable } from "@mapgen/lib/async/thenable.js";
import type { TObject } from "typebox";
import { type Artifact, type ArtifactReadValueOf, assertArtifact } from "../artifact/contract.js";
import { captureOwnDataRecord } from "../snapshot/own-data.js";
import { createStage } from "../stage/create.js";
import type { StageContract } from "../stage/types.js";
import { defineStep, type StepContract } from "../step/contract.js";
import { createStep } from "../step/create.js";
import type { ArtifactReader, StepModule } from "../step/types.js";
import type { RecipeProjection } from "./types.js";

export type Outputs = Readonly<Record<string, Artifact>>;
export type Observed<O extends Outputs> = { readonly [K in keyof O]: ArtifactReadValueOf<O[K]> };

const effectSteps = new WeakSet<object>();
const effectSinks = new WeakMap<MapContext, (value: unknown) => void>();

/** @internal The projection belongs to this execution only. */
export function setEffectSinkInternal(context: MapContext, sink: (value: unknown) => void) {
  effectSinks.set(context, sink);
}

/** @internal Track the step, not the stage container, which can be copied or regrouped. */
export function isEffectStepInternal(step: object): boolean {
  return effectSteps.has(step);
}

/** @internal Ordered projections never receive an adapter or outlive their active step. */
export function applyEffectInternal(context: MapContext, value: unknown) {
  const root = activeRecipeRootInternal(context);
  const projection = classifyThenable(value);
  if (projection.kind !== "none") {
    containThenable(projection);
    throw new TypeError("A recipe effect projection must complete synchronously");
  }
  const result = classifyThenable(effectSinks.get(root)?.(value));
  if (result.kind !== "none") {
    containThenable(result);
    throw new TypeError("A recipe effect sink must complete synchronously");
  }
}

type TerminalStep<Id extends string, Effect> = StepModule<
  StepContract<TObject<{}>, Id, undefined, readonly Artifact[], readonly [], undefined, undefined>,
  Effect
>;

/** A configurationless Core stage carrying the type of its synchronous host projection. */
export type EffectStage<Id extends string, Effect> = StageContract<
  "effects",
  undefined,
  readonly [TerminalStep<Id, Effect>],
  undefined,
  false
> &
  RecipeProjection<Effect>;

export type StageEffect<S> = S extends RecipeProjection<infer E> ? E : never;

/** Declare the last step using exact artifact inputs. A study can omit the host sink. */
export function createEffectStage<const O extends Outputs, const Id extends string, Effect>(
  inputs: O,
  effect: Readonly<{
    id: Id;
    project: (world: Observed<NoInfer<O>>, setup: MapSetup) => Effect;
  }>
): EffectStage<Id, Effect> {
  const selected = captureOwnDataRecord<Artifact>(inputs, "effect inputs");
  const byName = new Map<string, Artifact>();
  for (const { value } of selected) {
    assertArtifact(value);
    const prior = byName.get(value.name);
    if (prior && prior !== value)
      throw new TypeError(`Ambiguous effect input "${value.name}": select one artifact authority`);
    byName.set(value.name, value);
  }
  const { id, project } = effect;
  if (typeof project !== "function") throw new TypeError("Expected a recipe effect projection");
  const contract = defineStep({
    id,
    requires: Array.from(byName.values()),
    provides: [],
  });
  const terminal = createStep<typeof contract, Effect>(contract, {
    run(context, _config, _ops, deps) {
      const readers = deps.artifacts as Readonly<Record<string, ArtifactReader<Artifact>>>;
      const world = Object.freeze(
        Object.fromEntries(selected.map(({ key, value }) => [key, readers[value.name].read()]))
      ) as Observed<O>;
      return project(world, context.setup);
    },
  });
  effectSteps.add(terminal);
  return createStage({ id: "effects", steps: [terminal] });
}
