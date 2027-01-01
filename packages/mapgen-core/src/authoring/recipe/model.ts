import type { MapContext } from "@mapgen/core/map-context.js";
import type { MapSetup, MapSetupInput } from "@mapgen/core/map-setup.js";
import type { UnionToIntersection } from "type-fest";
import { type Static, type TObject, type TSchema, Type } from "typebox";
import { Value } from "typebox/value";
import type { Artifact, ArtifactReadValueOf } from "../artifact/contract.js";
import { readArtifact } from "../artifact/observation.js";
import type { BasePhysicalInitialSetupDefinition } from "../initial-setup/definition.js";
import { freezeContractGraph } from "../snapshot/contract-graph.js";
import { captureOwnDataArray, captureOwnDataRecord } from "../snapshot/own-data.js";
import { createStage } from "../stage/create.js";
import type { StageObservation } from "../stage/types.js";
import { isCanonicalStepInternal } from "../step/authority.js";
import { defineStep, type StepContract } from "../step/contract.js";
import { createStep } from "../step/create.js";
import {
  applyEffectInternal,
  bindInternal,
  type RecipeBinding,
  type RecipeProgram,
} from "./binding.js";
import { deriveRecipeConfigSchema } from "./config-schema.js";
import { createRecipe } from "./create.js";
import { buildRecipeDag, type RecipeDag } from "./dag.js";
import type { RecipeConfig, RecipeModule } from "./types.js";

type FieldStep = Readonly<{
  contract: StepContract<
    TObject,
    string,
    undefined,
    readonly Artifact[],
    readonly [Artifact],
    undefined,
    undefined
  >;
  run: (...args: never[]) => unknown;
}>;
type Groups = Readonly<Record<string, readonly FieldStep[]>>;
type Members<S extends Groups> = S[keyof S][number];
type ControlValues<P> = P extends FieldStep ? Static<P["contract"]["schema"]> : never;
type Settings<S extends Groups> = UnionToIntersection<ControlValues<Members<S>>>;
type Results<S extends Groups> = {
  readonly [A in Members<S>["contract"]["provides"][0] as A["name"]]: ArtifactReadValueOf<A>;
};

/** The public settings and output view over one compiled Core recipe. */
export type ModelRecipe<Id extends string, S extends Groups, Effect = never> = Omit<
  RecipeBinding<Settings<S>, MapSetupInput, Results<S>, Effect>,
  "compile"
> &
  Readonly<{
    id: Id;
    core: RecipeModule<RecipeConfig, RecipeConfig, BasePhysicalInitialSetupDefinition, Id>;
    stages: readonly StageObservation[];
    nativeSchema: TObject;
    affectedBy: (control: keyof Settings<S> & string) => string[];
    compile: (
      setup: MapSetupInput,
      ...config: [] | [settings: Settings<S>]
    ) => ModelProgram<S, Effect>;
  }>;

/** A typed model program with the same execution contract as staged recipes. */
export type ModelProgram<S extends Groups, Effect = never> = RecipeProgram<
  Settings<S>,
  MapSetupInput,
  Results<S>,
  Effect
>;

/**
 * Composes ordered, single-output models into one Core recipe. The flat control surface
 * is projected into the usual per-step configuration before the existing compiler runs.
 */
export function recipe<const Id extends string, const S extends Groups, Effect = never>(
  id: Id,
  definition: S,
  options?: {
    effect: { id: string; project: (world: Results<S>, setup: MapSetup) => Effect };
  }
): ModelRecipe<Id, S, Effect> {
  type Values = Settings<S>;
  const outputs = new Map<string, Artifact>();
  const controls = new Map<string, TSchema>();
  const groups = captureOwnDataRecord<readonly FieldStep[]>(definition, "recipe stages");
  if (!groups.length) throw new TypeError("A recipe needs a stage");
  const stages: StageObservation[] = groups.map(({ key: stageId, value: members }) => {
    const steps = captureOwnDataArray<FieldStep>(members, stageId);
    if (!steps.length) throw new TypeError("A stage needs at least one step");
    for (const step of steps) {
      if (!isCanonicalStepInternal(step)) throw new TypeError("Expected a Core step");
      const { contract } = step;
      const [output] = contract.provides;
      if (
        contract.provides.length !== 1 ||
        typeof output === "string" ||
        contract.ops ||
        contract.engine ||
        contract.initialSetup ||
        contract.requires.some((r) => typeof r === "string")
      )
        throw new TypeError(
          `Use createRecipe for step "${contract.id}" with explicit capabilities`
        );
      // graph() and affectedBy() are available before Core checks the selected execution plan.
      for (const input of contract.requires) {
        if (outputs.get(input.name) !== input)
          throw new Error(
            `${contract.id} needs an earlier producer of ${input.id} with the same authority`
          );
      }
      if (outputs.has(output.name)) throw new Error("Duplicate output " + output.name);
      outputs.set(output.name, output);
      for (const [key, schema] of Object.entries(contract.schema.properties)) {
        if (controls.has(key) && !Value.Equal(controls.get(key), schema))
          throw new Error("Conflicting controls: " + key + "; reuse the same definition");
        controls.set(key, schema);
      }
    }
    return Object.freeze(createStage({ id: stageId, steps }));
  });
  if (options) {
    const { id: effectId, project } = options.effect;
    if (typeof project !== "function") throw new TypeError("Expected a recipe effect projection");
    const contract = defineStep({
      id: effectId,
      requires: Array.from(outputs.values()),
      provides: [],
    });
    const effect = createStep(contract, {
      run(context, _config, _ops, deps) {
        const readers = deps.artifacts as Record<string, { read: () => unknown }>;
        const world = Object.freeze(
          Object.fromEntries(Array.from(outputs.keys(), (key) => [key, readers[key]!.read()]))
        ) as Results<S>;
        applyEffectInternal(context, project(world, context.setup));
      },
    });
    stages.push(createStage({ id: "effects", steps: [effect] }));
  }
  const core = createRecipe({
    id,
    namespace: id,
    operations: {},
    stages: stages as readonly StageObservation[],
  });
  const nativeSchema = deriveRecipeConfigSchema(stages);
  freezeContractGraph(nativeSchema);
  const schema = Type.Object(Object.fromEntries(controls), { additionalProperties: false });
  freezeContractGraph(schema);
  function graph(): RecipeDag {
    return buildRecipeDag({ recipeId: id, namespace: id, stages });
  }
  function affectedBy(key: keyof Values & string): string[] {
    if (!controls.has(key)) throw new Error("Unknown control: " + key);
    const dag = graph();
    const affected: string[] = [];
    const changed = new Set<string>();
    for (const stage of dag.stages) {
      for (const node of stage.steps) {
        const owner = stages[stage.order].steps[node.orderInStage].contract;
        if (
          Object.hasOwn((owner.schema as TObject).properties, key) ||
          node.artifactRequires.some((a) => changed.has(a.id))
        ) {
          affected.push(node.fullStepId);
          for (const a of node.artifactProvides) changed.add(a.id);
        }
      }
    }
    return affected;
  }

  function configFor(settings: Values) {
    const table = settings as Record<string, unknown>;
    return Object.fromEntries(
      stages.map((stage) => {
        const config: Record<string, unknown> = {};
        for (const { contract } of stage.steps) {
          const keys = Object.keys((contract.schema as TObject).properties);
          if (keys.length) config[contract.id] = Object.fromEntries(keys.map((k) => [k, table[k]]));
        }
        return [stage.id, config];
      })
    );
  }

  function collect(ctx: MapContext): Results<S> {
    return Object.freeze(
      Object.fromEntries(
        Array.from(outputs, ([key, authority]) => [key, readArtifact(ctx, authority)])
      )
    ) as Results<S>;
  }
  const extras = { core, stages: Object.freeze(stages), nativeSchema, affectedBy };
  return bindInternal<
    RecipeConfig,
    RecipeConfig,
    BasePhysicalInitialSetupDefinition,
    Values,
    Results<S>,
    typeof extras,
    Effect
  >(
    core,
    {
      schema,
      project: configFor,
      paths(stage, stepId) {
        const step = stage.steps.find((entry) => entry.contract.id === stepId)!;
        return Object.keys((step.contract.schema as TObject).properties).map((key) => [key]);
      },
      collect,
    },
    extras
  ) as ModelRecipe<Id, S, Effect>;
}
