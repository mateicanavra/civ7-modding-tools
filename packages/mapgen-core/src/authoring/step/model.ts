import type { MapSetup } from "@mapgen/core/map-setup.js";
import type { StepFacets } from "@mapgen/engine/step-facets.js";
import { type Static, type TObject, type TSchema, Type } from "typebox";
import type { Artifact, ArtifactReadValueOf, ArtifactValueOf } from "../artifact/contract.js";
import { freezeContractGraph } from "../snapshot/contract-graph.js";
import {
  captureOwnDataArray,
  captureOwnDataRecord,
  materializeOwnDataRecord,
} from "../snapshot/own-data.js";
import { isCanonicalStepInternal } from "./authority.js";
import { defineStep, type StepContract } from "./contract.js";
import { createStep } from "./create.js";
import type { ArtifactPublisher, ArtifactReader, StepModule } from "./types.js";

const MODEL_KEYS = new Set(["output", "from", "controls", "description", "run", "metrics", "viz"]);
type Controls = Readonly<Record<string, TSchema>>;
type Source = Artifact | { readonly contract: { readonly provides: readonly [Artifact] } };
type Output<P extends Source> = P extends Artifact
  ? P
  : P extends { contract: { provides: readonly [infer A extends Artifact] } }
    ? A
    : never;
type Dependencies<D extends readonly Source[]> = { readonly [K in keyof D]: Output<D[K]> };
type Inputs<D extends readonly Source[]> = {
  readonly [A in Output<D[number]> as A["name"]]: ArtifactReadValueOf<A>;
};
type Settings<C extends Controls> = Static<TObject<C>>;
type ModelDefinition<A extends Artifact, D extends readonly Source[], C extends Controls> = {
  output: A;
  from?: D;
  controls?: C;
  description?: string;
  run: (
    model: NoInfer<
      Readonly<{
        setup: MapSetup;
        inputs: Inputs<D>;
        settings: Readonly<Settings<C>>;
      }>
    >
  ) => NoInfer<ArtifactValueOf<A>>;
} & NoInfer<StepFacets<Settings<C>, ArtifactReadValueOf<A>>>;

type ModelContract<
  Id extends string,
  A extends Artifact,
  C extends Controls,
  R extends readonly Artifact[],
> = StepContract<TObject<C>, Id, undefined, R, readonly [A], undefined, undefined>;

/** A normal Core step that publishes one artifact and projects that value to its facets. */
export interface ModelStep<
  Id extends string,
  A extends Artifact,
  C extends Controls,
  R extends readonly Artifact[],
> extends StepModule<ModelContract<Id, A, C, R>, ArtifactReadValueOf<A>> {}

/**
 * Binds a pure, synchronous model directly to a Core step. A producer denotes its one
 * artifact; use the artifact itself when its contract lives in a separate module.
 */
export function step<
  const Id extends string,
  const A extends Artifact,
  const D extends readonly Source[] = readonly [],
  const C extends Controls = {},
>(id: Id, definition: ModelDefinition<A, D, C>): ModelStep<Id, A, C, Dependencies<D>> {
  const fields = captureOwnDataRecord(definition, `step "${id}"`);
  for (const { key } of fields) {
    if (!MODEL_KEYS.has(key)) {
      throw new TypeError(
        `step "${id}" cannot declare "${key}"; use defineStep and createStep for explicit capabilities`
      );
    }
  }
  const { output, run, controls, from, metrics, viz, description } = materializeOwnDataRecord(
    fields
  ) as ModelDefinition<A, D, C>;
  if (typeof run !== "function") throw new TypeError(`step "${id}" needs a model function`);
  const requires = captureOwnDataArray<Source>(
    from === undefined ? [] : from,
    `step "${id}" inputs`
  ).map((source) => {
    if (!("contract" in source)) return source;
    if (!isCanonicalStepInternal(source) || source.contract.provides.length !== 1)
      throw new TypeError(`step "${id}" needs a single-output producer or an explicit artifact`);
    return source.contract.provides[0];
  }) as Dependencies<D>;
  const props = captureOwnDataRecord<TSchema>(
    controls === undefined ? {} : controls,
    `step "${id}" controls`
  );
  const contract = defineStep({
    id,
    description,
    requires,
    provides: [output],
    schema: props.length
      ? Type.Object(materializeOwnDataRecord(props), { additionalProperties: false })
      : undefined,
  }) as ModelContract<Id, A, C, Dependencies<D>>;
  freezeContractGraph(contract.schema);
  return createStep<typeof contract, ArtifactReadValueOf<A>>(contract, {
    run({ setup }, settings, _ops, deps) {
      // The contract owns the exact read and write ports. Only the key lookup is dynamic.
      const readers = deps.artifacts as Readonly<Record<string, ArtifactReader<Artifact>>>;
      const inputs = Object.fromEntries(
        requires.map((a) => [a.name, readers[a.name].read()])
      ) as Inputs<D>;
      const sinks = deps.artifacts as Readonly<Record<string, ArtifactPublisher<A>>>;
      return sinks[output.name].publish(run({ setup, inputs, settings }));
    },
    metrics,
    viz,
  });
}
