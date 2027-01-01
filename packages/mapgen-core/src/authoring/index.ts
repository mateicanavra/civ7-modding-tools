export type { VizGridProjection } from "@civ7/mapgen-viz";
export type { CompletionId } from "@mapgen/engine/completion.js";
export type {
  StepFacetFailure,
  StepFacetInput,
  StepFacetSinkContext,
  StepFacetSinks,
  StepFacets,
} from "@mapgen/engine/step-facets.js";
export type { Static, TSchema } from "typebox";
export { Type } from "typebox";
export { grids } from "./artifact/grid.js";
export type {
  Artifact,
  ArtifactCatalog,
  ArtifactObservation,
  ArtifactReadValueOf,
  ArtifactValueOf,
  DeepReadonly,
} from "./artifact/index.js";
export {
  ArtifactDoublePublishError,
  ArtifactMissingError,
  ArtifactValidationError,
  defineArtifact,
  defineArtifactCatalog,
  observeArtifact,
  readArtifact,
} from "./artifact/index.js";
export type { ReadonlyTypedArray } from "./data/readonly-data.js";
export type {
  DomainAggregateContract,
  DomainAggregateContractAny,
  DomainContract,
  DomainContractAny,
  DomainModule,
  DomainOpImplementationsForContracts,
  DomainRouter,
  DomainSubdomainContract,
  DomainSubdomainContractAny,
  DomainSubdomainRouter,
} from "./domain/index.js";
export {
  createDomain,
  createDomainRouter,
  createDomainSubdomainRouter,
  defineDomain,
  defineDomainSubdomain,
} from "./domain/index.js";
export type {
  BasePhysicalInitialSetupDefinition,
  DeepReadonlyInitialSetup,
  InitialSetupDefinition,
  InitialSetupInputOf,
  InitialSetupRefinement,
  InitialSetupValueOf,
} from "./initial-setup/index.js";
export {
  basePhysicalInitialSetupDefinition,
  defineInitialSetup,
} from "./initial-setup/index.js";
export { collectOperations } from "./operation/bindings.js";
export type {
  AdmittedBuffer,
  AdmittedOperationInput,
  DomainOp,
  DomainOpKind,
  GridBuffer,
  OpContract,
  OpContractLike,
  OperationInput,
  OperationInputAdmissionIssue,
  OpStrategyId,
  OpTypeBag,
  OpTypeBagOf,
  StrategyDefinition,
  StrategyDescriptor,
  StrategyDescriptorFor,
  StrategyImpl,
  StrategyImplFor,
  StrategySelection,
} from "./operation/index.js";
export {
  createOp,
  createStrategy,
  defineOp,
  defineStrategy,
  OperationInputAdmissionError,
} from "./operation/index.js";
export {
  assertRecipeBinding,
  bindRecipe,
  type RecipeBinding,
  type RecipeProgram,
} from "./recipe/binding.js";
export { createEffectStage, type EffectStage } from "./recipe/effect.js";
export type {
  BuildRecipeDagInput,
  CompiledRecipeConfigOf,
  RecipeConfig,
  RecipeDag,
  RecipeDagArtifactRef,
  RecipeDagDiagnostic,
  RecipeDagEdge,
  RecipeDagEndpoint,
  RecipeDagStage,
  RecipeDagStageInput,
  RecipeDagStep,
  RecipeDagStepContractInput,
  RecipeDefinition,
  RecipeInitialSetupDefinitionOf,
  RecipeInitialSetupInputOf,
  RecipeInitialSetupValueOf,
  RecipeModule,
  RecipePlanEvidence,
  RecipeProjection,
  RecipePublicConfigOf,
} from "./recipe/index.js";
export {
  affectedSteps,
  buildRecipeDag,
  createRecipe,
  deriveRecipeConfigSchema,
} from "./recipe/index.js";
export { type ModelProgram, type ModelRecipe, recipe } from "./recipe/model.js";
export {
  assertFloat32Array,
  assertInt8Array,
  assertInt16Array,
  assertInt32Array,
  assertTypedArrayOf,
  assertUint8Array,
  assertUint16Array,
  assertUint32Array,
  isFloat32Array,
  isInt8Array,
  isInt16Array,
  isInt32Array,
  isTypedArrayOf,
  isUint8Array,
  isUint16Array,
  isUint32Array,
  type TTypedArraySchema,
  type TypedArrayCardinality,
  type TypedArrayCardinalityPaths,
  TypedArraySchemas,
} from "./schema/typed-array.js";
export type {
  EmptyStageConfig,
  StageAuthoringConfigLayer,
  StageAuthoringModel,
  StageAuthoringRuntimeStep,
  StageObservation,
} from "./stage/index.js";
export {
  assertStageId,
  createStage,
  deriveStageAuthoringModel,
  StageIdSchema,
} from "./stage/index.js";
export type {
  OpContractAny,
  StepContext,
  StepContract,
  StepDependency,
  StepDependencyList,
  StepEngineDecl,
  StepOpsDecl,
  StepRuntimeOps,
} from "./step/index.js";
export { createStep, defineStep } from "./step/index.js";
export { type ModelStep, step } from "./step/model.js";
export type {
  Step,
  StepDeps,
  StepModule,
} from "./step/types.js";
