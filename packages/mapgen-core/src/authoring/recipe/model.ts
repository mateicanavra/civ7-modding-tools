import type { EngineAdapter } from "@civ7/adapter";
import { validateStrict } from "@mapgen/compiler/normalize.js";
import { createMapContext, type MapContext } from "@mapgen/core/map-context.js";
import type { MapSetupInput } from "@mapgen/core/map-setup.js";
import type { ExecutionPlan } from "@mapgen/engine/execution-plan.js";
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
import type { StepContract } from "../step/contract.js";
import { deriveRecipeConfigSchema } from "./config-schema.js";
import { createRecipe } from "./create.js";
import { buildRecipeDag, type RecipeDag } from "./dag.js";
import type {
  RecipeAsyncExecutionOptions,
  RecipeConfig,
  RecipeExecutionOptions,
  RecipeModule,
  RecipePlanEvidence,
} from "./types.js";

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
export interface ModelRecipe<Id extends string, S extends Groups> {
  readonly id: Id;
  readonly core: RecipeModule<RecipeConfig, RecipeConfig, BasePhysicalInitialSetupDefinition, Id>;
  readonly stages: readonly StageObservation[];
  readonly schema: TObject;
  readonly nativeSchema: TObject;
  readonly defaults: Readonly<Settings<S>>;
  /** Admit complete imported JSON without defaulting or repairing it. */
  readonly admit: (input: unknown) => Readonly<Settings<S>>;
  /** Construct a new, complete preset from recipe defaults and typed edits. */
  readonly resolve: (changes?: Partial<Settings<S>>) => Readonly<Settings<S>>;
  readonly graph: () => RecipeDag;
  readonly affectedBy: (control: keyof Settings<S> & string) => string[];
  readonly compile: (
    setup: MapSetupInput,
    ...config: [] | [settings: Settings<S>]
  ) => ModelProgram<S>;
}

/** An admitted set of model settings and the exact Core plan shared by all executions. */
export type ModelProgram<S extends Groups> = Readonly<{
  settings: Readonly<Settings<S>>;
  plan: ExecutionPlan;
  inspect: () => RecipePlanEvidence;
  run: (adapter: EngineAdapter, options?: RecipeExecutionOptions) => Results<S>;
  runAsync: (adapter: EngineAdapter, options?: RecipeAsyncExecutionOptions) => Promise<Results<S>>;
}>;

/**
 * Composes ordered, single-output models into one Core recipe. The flat control surface
 * is projected into the usual per-step configuration before the existing compiler runs.
 */
export function recipe<const Id extends string, const S extends Groups>(
  id: Id,
  definition: S
): ModelRecipe<Id, S> {
  type Values = Settings<S>;
  type Edits = Partial<Values>;
  const outputs = new Map<string, Artifact>();
  const controls = new Map<string, TSchema>();
  const groups = captureOwnDataRecord<readonly FieldStep[]>(definition, "recipe stages");
  if (!groups.length) throw new TypeError("A recipe needs a stage");
  const stages = groups.map(({ key: stageId, value: members }) => {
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
  function admit(input: unknown): Values {
    const { value, errors } = validateStrict<Values>(schema, input, "/controls");
    if (errors.length) throw new TypeError(errors.map((e) => e.path + ": " + e.message).join("; "));
    return value;
  }
  const defaults = admit(Value.Create(schema));
  function resolve(edits: Edits = {}): Values {
    const overrides = captureOwnDataRecord(edits, "control edits");
    return admit({
      ...defaults,
      ...Object.fromEntries(overrides.map(({ key, value }) => [key, value])),
    });
  }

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
          Object.hasOwn(owner.schema.properties, key) ||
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
          const keys = Object.keys(contract.schema.properties);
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
  function compile(input: MapSetupInput, ...config: [] | [settings: Values]): ModelProgram<S> {
    const settings = config.length === 0 ? defaults : admit(config[0]);
    const plan = core.compile(input, configFor(settings));
    const context = (adapter: EngineAdapter) => createMapContext({ adapter, setup: plan.setup });
    return Object.freeze({
      settings,
      plan,
      inspect: () => core.inspectPlan(plan),
      run(adapter: EngineAdapter, options?: RecipeExecutionOptions) {
        const ctx = context(adapter);
        core.execute(ctx, plan, options);
        return collect(ctx);
      },
      async runAsync(adapter: EngineAdapter, options?: RecipeAsyncExecutionOptions) {
        const ctx = context(adapter);
        await core.executeAsync(ctx, plan, options);
        return collect(ctx);
      },
    });
  }
  return Object.freeze({
    id,
    core,
    stages: Object.freeze(stages),
    defaults,
    admit,
    resolve,
    compile,
    graph,
    affectedBy,
    schema,
    nativeSchema,
  });
}
