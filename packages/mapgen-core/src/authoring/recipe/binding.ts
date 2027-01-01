import type { EngineAdapter } from "@civ7/adapter";
import { validateStrict } from "@mapgen/compiler/normalize.js";
import {
  activeRecipeRootInternal,
  createMapContext,
  type MapContext,
} from "@mapgen/core/map-context.js";
import type { ExecutionPlan } from "@mapgen/engine/execution-plan.js";
import { classifyThenable, containThenable } from "@mapgen/lib/async/thenable.js";
import type { TObject } from "typebox";
import { Value } from "typebox/value";
import type { Artifact, ArtifactReadValueOf } from "../artifact/contract.js";
import { readArtifact } from "../artifact/observation.js";
import {
  basePhysicalInitialSetupDefinition,
  type InitialSetupDefinition,
  type InitialSetupInputOf,
} from "../initial-setup/definition.js";
import { freezeContractGraph } from "../snapshot/contract-graph.js";
import { captureOwnDataRecord } from "../snapshot/own-data.js";
import type { StageObservation } from "../stage/types.js";
import { formatRecipeStepId } from "./artifact-analysis.js";
import { deriveRecipeConfigSchema } from "./config-schema.js";
import { recipeDeclarationInternal } from "./create.js";
import { buildRecipeDag, type RecipeDag } from "./dag.js";
import type { RecipeAsyncExecutionOptions, RecipeExecutionOptions, RecipeModule } from "./types.js";

declare const bindingBrand: unique symbol;
const bindings = new WeakSet<object>();
const effectSinks = new WeakMap<MapContext, (value: unknown) => void>();

type HostOptions<Effect> = Readonly<{
  emitEvidence?: (line: string) => void;
  /** Synchronous native projection inside the last declared step. Absent in a study. */
  applyEffect?: (value: Effect) => void;
}>;

/** A program always executes its own plan and reads the declared outputs from that execution. */
export type RecipeProgram<Settings, Setup, Result, Effect = never> = Readonly<{
  settings: Readonly<Settings>;
  plan: ExecutionPlan;
  inspect: () => Readonly<{
    recipeId: string;
    planFingerprint: string;
    initialSetup: Readonly<{ definitionId: string; value: Setup }>;
  }>;
  run: (adapter: EngineAdapter, options?: RecipeExecutionOptions & HostOptions<Effect>) => Result;
  runAsync: (
    adapter: EngineAdapter,
    options?: RecipeAsyncExecutionOptions & HostOptions<Effect>
  ) => Promise<Result>;
}>;

/** Public settings and results of a genuine Core recipe. Hosts cannot replace its execution. */
export type RecipeBinding<Settings, Setup, Result, Effect = never> = Readonly<{
  [bindingBrand]: true;
  id: string;
  /** Exact Core setup authority, independent of textual IDs or schema similarity. */
  usesPhysicalSetup: boolean;
  schema: TObject;
  defaults: Readonly<Settings>;
  admit: (input: unknown) => Readonly<Settings>;
  resolve: (edits?: Partial<Settings>) => Readonly<Settings>;
  graph: () => RecipeDag;
  settingsPaths: (fullStepId: string) => readonly (readonly string[])[];
  compile: (setup: Setup, settings: Settings) => RecipeProgram<Settings, Setup, Result, Effect>;
}>;

/** Refuse structural lookalikes before accessing any methods, including copies of real bindings. */
export function assertRecipeBinding(
  value: unknown
): asserts value is RecipeBinding<unknown, never, unknown, unknown> {
  if (typeof value !== "object" || value === null || !bindings.has(value)) {
    throw new TypeError("Expected an authentic Core recipe binding");
  }
}

type Outputs = Readonly<Record<string, Artifact>>;
type Observed<O extends Outputs> = { readonly [K in keyof O]: ArtifactReadValueOf<O[K]> };

/** Bind a staged recipe's own settings schema and selected terminal artifacts. */
export function bindRecipe<
  Config,
  Compiled,
  D extends InitialSetupDefinition,
  const O extends Outputs = {},
>(
  module: RecipeModule<Config, Compiled, D>,
  outputs?: O
): RecipeBinding<Config, InitialSetupInputOf<D>, Observed<O>> {
  const { stages } = recipeDeclarationInternal(module);
  const providers = new Set(
    stages.flatMap((stage) => stage.steps.flatMap((s) => s.contract.provides))
  );
  const selected = captureOwnDataRecord<Artifact>(outputs ?? {}, "recipe outputs");
  for (const { key, value } of selected) {
    if (typeof value !== "object" || !providers.has(value)) {
      throw new TypeError(`Output "${key}" requires its exact recipe artifact`);
    }
  }
  return bindInternal(
    module,
    {
      schema: deriveRecipeConfigSchema(stages),
      project: (config: Config) => config,
      paths(stage, stepId) {
        const path = stage.authoring.config.focusPathsByStepId[stepId];
        return path?.length ? [[stage.id, ...path]] : [];
      },
      collect: (context) =>
        Object.freeze(
          Object.fromEntries(selected.map(({ key, value }) => [key, readArtifact(context, value)]))
        ) as Observed<O>,
    },
    {}
  );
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

/** @internal Both flat controls and structured stages share this single admission and execution path. */
export function bindInternal<
  Config,
  Compiled,
  D extends InitialSetupDefinition,
  Settings,
  Result,
  Extras extends object,
  Effect = never,
>(
  module: RecipeModule<Config, Compiled, D>,
  surface: {
    schema: TObject;
    project: (settings: Settings) => Config;
    paths: (stage: StageObservation, stepId: string) => readonly (readonly string[])[];
    collect: (context: MapContext) => Result;
  },
  extras: Extras
): RecipeBinding<Settings, InitialSetupInputOf<D>, Result, Effect> & Extras {
  const { namespace, stages } = recipeDeclarationInternal(module);
  const { schema, project, collect } = surface;
  freezeContractGraph(schema);
  const paths = new Map<string, readonly (readonly string[])[]>();
  for (const stage of stages) {
    for (const { contract } of stage.steps) {
      const fullId = formatRecipeStepId({
        namespace,
        recipeId: module.id,
        stageId: stage.id,
        stepId: contract.id,
      });
      paths.set(
        fullId,
        Object.freeze(surface.paths(stage, contract.id).map((p) => Object.freeze([...p])))
      );
    }
  }

  function admit(input: unknown): Settings {
    const { value, errors } = validateStrict<Settings>(schema, input, "/config");
    if (errors.length) throw new TypeError(errors.map((e) => e.path + ": " + e.message).join("; "));
    return value;
  }
  const defaults = admit(Value.Create(schema));
  function resolve(edits: Partial<Settings> = {}) {
    const overrides = captureOwnDataRecord(edits, "control edits");
    return admit({
      ...defaults,
      ...Object.fromEntries(overrides.map(({ key, value }) => [key, value])),
    });
  }
  function compile(
    input: InitialSetupInputOf<D>,
    ...args: [] | [settings: Settings]
  ): RecipeProgram<Settings, InitialSetupInputOf<D>, Result, Effect> {
    const settings = args.length === 0 ? defaults : admit(args[0]);
    const plan = module.compile(input, project(settings));
    function context(adapter: EngineAdapter, options?: HostOptions<Effect>) {
      const ctx = createMapContext({
        adapter,
        setup: plan.setup,
        emitEvidence: options?.emitEvidence,
      });
      if (options?.applyEffect)
        effectSinks.set(ctx, options.applyEffect as (value: unknown) => void);
      return ctx;
    }
    return Object.freeze({
      settings,
      plan,
      inspect: () => module.inspectPlan(plan),
      run(adapter: EngineAdapter, options?: RecipeExecutionOptions & HostOptions<Effect>) {
        const ctx = context(adapter, options);
        module.execute(ctx, plan, options);
        return collect(ctx);
      },
      async runAsync(
        adapter: EngineAdapter,
        options?: RecipeAsyncExecutionOptions & HostOptions<Effect>
      ) {
        const ctx = context(adapter, options);
        await module.executeAsync(ctx, plan, options);
        return collect(ctx);
      },
    });
  }
  const binding = Object.freeze({
    ...extras,
    id: module.id,
    usesPhysicalSetup: module.initialSetup === basePhysicalInitialSetupDefinition,
    schema,
    defaults,
    admit,
    resolve,
    graph: () => buildRecipeDag({ recipeId: module.id, namespace, stages }),
    settingsPaths: (fullStepId: string) => paths.get(fullStepId) ?? [],
    compile,
  });
  bindings.add(binding);
  return binding as RecipeBinding<Settings, InitialSetupInputOf<D>, Result, Effect> & Extras;
}
