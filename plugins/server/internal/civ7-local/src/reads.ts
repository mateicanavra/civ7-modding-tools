import {
  Civ7GameOptionsSchema,
  Civ7MapOptionsSchema,
  Civ7PlayerSetupsSchema,
  Civ7SignedIntSeedSchema,
} from "@civ7/map-policy/setup";
import { mapConfigEnvelopeSchema } from "@civ7/mapgen-config";
import type { RecipeDag } from "@civ7/mapgen-core/authoring/recipe-dag";
import { savedSetupConfigRef } from "@civ7/studio-run-workspace/launch-envelope";
import { standard } from "@habitat-ai/sdk/service/schema";
import { eventIterator, oc, type } from "@orpc/contract";
import { Refine, type Static, Type } from "typebox";

const setupObservedScalarSchema = Type.Union([
  Type.String(),
  Type.Number(),
  Type.Boolean(),
  Type.Null(),
]);

const setupObservedValueSchema = Type.Union([setupObservedScalarSchema, Type.Array(Type.String())]);

const setupInvalidReasonSchema = Type.Union([Type.String(), Type.Number(), Type.Null()]);

/** Live value-domain evidence used by Studio to build one setup select option. */
const civ7SetupPossibleValueSchema = Type.Object(
  {
    value: setupObservedScalarSchema,
    destroyed: Type.Optional(Type.Boolean()),
    hidden: Type.Optional(Type.Boolean()),
    readOnly: Type.Optional(Type.Boolean()),
    invalidReason: Type.Optional(setupInvalidReasonSchema),
  },
  { additionalProperties: false }
);

/** Closed observation of one Civ7 setup parameter and its current authoring availability. */
const civ7SetupParameterSchema = Type.Object(
  {
    id: Type.String({ minLength: 1 }),
    exists: Type.Boolean(),
    value: Type.Optional(setupObservedValueSchema),
    destroyed: Type.Optional(Type.Boolean()),
    hidden: Type.Optional(Type.Boolean()),
    readOnly: Type.Optional(Type.Boolean()),
    invalidReason: Type.Optional(setupInvalidReasonSchema),
    possibleValues: Type.Optional(Type.Array(civ7SetupPossibleValueSchema)),
  },
  { additionalProperties: false }
);

const civ7SetupParametersSchema = Refine(
  Type.Array(civ7SetupParameterSchema),
  (parameters) => new Set(parameters.map(({ id }) => id)).size === parameters.length,
  () => "Civ7 setup parameter observations must use unique id values."
);

/** Closed player-scoped parameter group used by Studio's setup authoring controls. */
const civ7SetupPlayerGroupSchema = Type.Object(
  {
    playerId: Type.Integer({ minimum: 0, maximum: 63 }),
    parameters: civ7SetupParametersSchema,
  },
  { additionalProperties: false }
);

const civ7SetupPlayerGroupsSchema = Refine(
  Type.Array(civ7SetupPlayerGroupSchema),
  (players) => new Set(players.map(({ playerId }) => playerId)).size === players.length,
  () => "Civ7 setup player observations must use unique playerId values."
);

/** Closed selected-map evidence used to adopt the active map script into Studio state. */
const civ7SetupSelectedMapSchema = Type.Object(
  {
    file: Type.String({ minLength: 1 }),
    value: Type.Optional(Type.String()),
  },
  { additionalProperties: false }
);

/**
 * Minimal live Civ7 setup observation consumed by Studio.
 * Provider state, endpoint identity, raw values, and unconsumed probes remain server-private.
 */
const civ7SetupSnapshotSchema = Type.Object(
  {
    selectedMap: Type.Optional(civ7SetupSelectedMapSchema),
    parameters: civ7SetupParametersSchema,
    players: civ7SetupPlayerGroupsSchema,
    localPlayerId: Type.Optional(Type.Integer({ minimum: 0, maximum: 63 })),
  },
  { additionalProperties: false }
);

/** Saved Civ7 setup evidence that may be absent when the file cannot prove a field exactly. */
const savedSetupConfigurationSummarySchema = Type.Object(
  {
    gameSpeed: Type.Optional(Type.String()),
    mapSize: Type.Optional(Type.String()),
    mapName: Type.Optional(Type.String()),
    leader: Type.Optional(Type.String()),
    civilization: Type.Optional(Type.String()),
    difficulty: Type.Optional(Type.String()),
    mapSeed: Type.Optional(Civ7SignedIntSeedSchema),
    gameSeed: Type.Optional(Civ7SignedIntSeedSchema),
    playerCount: Type.Optional(Type.Integer({ minimum: 1, maximum: 64 })),
  },
  { additionalProperties: false }
);

/** One saved Civ7 configuration projected into the grouped setup model used at launch. */
const savedSetupConfigurationSchema = Type.Object(
  {
    ...savedSetupConfigRef.properties,
    summary: savedSetupConfigurationSummarySchema,
    gameOptions: Civ7GameOptionsSchema,
    mapOptions: Civ7MapOptionsSchema,
    playerOptions: Civ7PlayerSetupsSchema,
  },
  { additionalProperties: false }
);

/** Closed public response for listing provider-neutral saved Civ7 configurations. */
const savedConfigsOutputSchema = Type.Object(
  {
    ok: Type.Literal(true),
    observedAt: Type.String(),
    configurations: Type.Array(savedSetupConfigurationSchema),
  },
  { additionalProperties: false }
);

/** Top-level health states emitted by the live-game watcher. */
const liveGameStatusKindSchema = Type.Union([
  Type.Literal("idle"),
  Type.Literal("ok"),
  Type.Literal("error"),
]);

/** Lifecycle states for the optional detailed map snapshot. */
const liveGameSnapshotStatusSchema = Type.Union([
  Type.Literal("idle"),
  Type.Literal("loading"),
  Type.Literal("ok"),
  Type.Literal("stale"),
  Type.Literal("error"),
]);

/** Evidence states relating the observed game to a Studio-authored run. */
const liveGameBindingStatusSchema = Type.Union([
  Type.Literal("unbound-runtime"),
  Type.Literal("proven-studio-run"),
  Type.Literal("stale"),
  Type.Literal("partial"),
  Type.Literal("failed"),
]);

const closed = { additionalProperties: false } as const;
// A live sample identifies a matched game on this connection. Never offer
// shell or unbound identities to Studio as targets for a new action.
const liveTarget = Type.Object(
  {
    serverInstanceId: Type.String({ minLength: 1 }),
    target: Type.Object(
      {
        realm: Type.Literal("game"),
        boot: Type.String({ minLength: 1, maxLength: 128 }),
        epoch: Type.Integer({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER }),
      },
      closed
    ),
  },
  closed
);

/** Closed event payload combining live health, snapshot identity, and binding evidence. */
const liveGameStateSchema = Type.Object(
  {
    status: liveGameStatusKindSchema,
    observedTarget: Type.Optional(liveTarget),
    turn: Type.Optional(Type.Number()),
    gameHash: Type.Optional(Type.Number()),
    seed: Type.Optional(Type.Number()),
    readiness: Type.Optional(Type.String()),
    autoplayActive: Type.Optional(Type.Boolean()),
    autoplayPaused: Type.Optional(Type.Boolean()),
    updatedAt: Type.Optional(Type.String()),
    error: Type.Optional(Type.String()),
    snapshotStatus: Type.Optional(liveGameSnapshotStatusSchema),
    snapshotId: Type.Optional(Type.String()),
    snapshotHash: Type.Optional(Type.String()),
    bindingStatus: Type.Optional(liveGameBindingStatusSchema),
    failureCount: Type.Optional(Type.Number()),
  },
  { additionalProperties: false }
);

const empty = standard(Type.Object({}, closed));
const mapConfigs = Type.Object(
  { configs: Type.Array(mapConfigEnvelopeSchema), incomplete: Type.Boolean() },
  closed
);
const optionList = Type.Array(Type.Object({ label: Type.String(), value: Type.String() }, closed));
const catalog = Type.Object(
  {
    ok: Type.Literal(true),
    catalog: Type.Object(
      {
        observedAt: Type.String(),
        leaders: optionList,
        civilizations: optionList,
        difficulties: optionList,
        gameSpeeds: optionList,
      },
      closed
    ),
  },
  closed
);
const setup = Type.Object(
  { ok: Type.Literal(true), observedAt: Type.String(), setup: civ7SetupSnapshotSchema },
  closed
);
const event = Type.Union([
  Type.Object(
    {
      type: Type.Literal("hello"),
      observedAt: Type.String(),
      serverInstanceId: Type.String(),
      serverStartedAt: Type.String(),
    },
    closed
  ),
  Type.Object({ type: Type.Literal("operation"), observedAt: Type.String() }, closed),
]);
const live = Type.Object(
  { type: Type.Literal("live-game"), state: liveGameStateSchema, observedAt: Type.String() },
  closed
);
const read = oc.errors({
  SERVICE_UNAVAILABLE: { status: 503, message: "Local data unavailable." },
});

/** Public read models; adapters to local files and the game stay at the application. */
export interface HostReads {
  mapConfigs(): Promise<Static<typeof mapConfigs>>;
  recipeDag(input: { recipeId: string }): Promise<RecipeDag>;
  setupCatalog(input: Record<string, never>): Promise<Static<typeof catalog>>;
  savedConfigs(input: Record<string, never>): Promise<Static<typeof savedConfigsOutputSchema>>;
  setupConfig(input: Record<string, never>): Promise<Static<typeof setup>>;
}

export type StudioEvent = Static<typeof event>;
export type LiveEvent = Static<typeof live>;

export const readContract = {
  authoring: {
    mapConfigs: read.input(empty).output(standard(mapConfigs)),
    recipeDag: read
      .errors({ NOT_FOUND: { status: 404, message: "Unknown recipe." } })
      .input(
        standard(Type.Object({ recipeId: Type.String({ minLength: 1, maxLength: 200 }) }, closed))
      )
      .output(type<RecipeDag>()),
  },
  control: {
    setupConfig: read.input(empty).output(standard(setup)),
    setupCatalog: read.input(empty).output(standard(catalog)),
    savedConfigs: read.input(empty).output(standard(savedConfigsOutputSchema)),
  },
  studio: {
    eventsWatch: oc.input(empty).output(eventIterator(standard(event))),
    liveWatch: oc.input(empty).output(eventIterator(standard(live))),
  },
};
