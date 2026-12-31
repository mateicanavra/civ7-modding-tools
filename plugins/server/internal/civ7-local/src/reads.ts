import {
  Civ7GameOptionsSchema,
  Civ7MapOptionsSchema,
  Civ7PlayerSetupsSchema,
  Civ7SignedIntSeedSchema,
} from "@civ7/map-policy/setup";
import { mapConfigEnvelopeSchema } from "@civ7/mapgen-config";
import { savedSetupConfigRef } from "@civ7/studio-run-workspace/launch-envelope";
import { standard } from "@habitat-ai/sdk/service/schema";
import { eventIterator, oc } from "@orpc/contract";
import { type Static, Type } from "typebox";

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

/** Passive game status. Only an explicit reportedSeeds read returns Civ settings. */
const liveGameStateSchema = Type.Object(
  {
    status: liveGameStatusKindSchema,
    observedTarget: Type.Optional(liveTarget),
    turn: Type.Optional(Type.Number()),
    autoplayActive: Type.Optional(Type.Boolean()),
    autoplayPaused: Type.Optional(Type.Boolean()),
    updatedAt: Type.Optional(Type.String()),
    error: Type.Optional(Type.String()),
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
export type ObservedTarget = Static<typeof liveTarget>;
const reportedSeeds = Type.Object(
  {
    observedTarget: liveTarget,
    observedAt: Type.String(),
    turn: Type.Integer({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER }),
    mapSeed: Civ7SignedIntSeedSchema,
    gameSeed: Civ7SignedIntSeedSchema,
  },
  closed
);
const event = Type.Union([
  Type.Object(
    {
      type: Type.Literal("hello"),
      observedAt: Type.String(),
      serverInstanceId: Type.String(),
      serverStartedAt: Type.String(),
      // The host selected draft Start. Operations checks the shell and target on every request.
      studioStart: Type.Optional(Type.Literal(true)),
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
  setupCatalog(input: Record<string, never>): Promise<Static<typeof catalog>>;
  savedConfigs(input: Record<string, never>): Promise<Static<typeof savedConfigsOutputSchema>>;
}

export type StudioEvent = Static<typeof event>;
export type LiveEvent = Static<typeof live>;

export const readContract = {
  authoring: {
    mapConfigs: read.input(empty).output(standard(mapConfigs)),
  },
  control: {
    reportedSeeds: read
      .input(standard(Type.Object({ observedTarget: liveTarget }, closed)))
      .output(standard(reportedSeeds)),
    setupCatalog: read.input(empty).output(standard(catalog)),
    savedConfigs: read.input(empty).output(standard(savedConfigsOutputSchema)),
  },
  studio: {
    eventsWatch: oc.input(empty).output(eventIterator(standard(event))),
    liveWatch: oc.input(empty).output(eventIterator(standard(live))),
  },
};
