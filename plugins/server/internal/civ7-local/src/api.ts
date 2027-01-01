import "@habitat-ai/sdk/plugins/server/effect";
import type { Civ7Operations } from "@civ7/operations/client";
import type { PlayReader } from "@civ7/play/client";
import {
  defineServerInternalPlugin,
  implementServerInternalPlugin,
  type PluginFactory,
  type ServerInternalPluginDefinition,
  type ServerPluginContext,
  type ServiceUse,
  useService,
} from "@habitat-ai/sdk/plugins/server";
import { ORPCError, type Router } from "@orpc/server";
import { Effect } from "effect";
import { operations, runInGame, saveDeploy } from "./actions.js";
import { autoplay } from "./autoplay.js";
import { begin, exit, restart, returnToMenu } from "./game-action.js";
import {
  type HostReads,
  type LiveEvent,
  type ObservedTarget,
  readContract,
  type StudioEvent,
} from "./reads.js";
import { start } from "./start.js";

export type { HostReads, LiveEvent, ObservedTarget, StudioEvent } from "./reads.js";

// Only these caller contracts are mounted. Services supply the bound handlers.
const contract = {
  saveDeploy,
  runInGame,
  operations,
  autoplay,
  restart,
  begin,
  returnToMenu,
  exit,
  start,
  ...readContract,
};

export type LocalContract = typeof contract;

type LocalOptions = {
  operations: Civ7Operations;
  reader: PlayReader;
  identifyReader(expected: ObservedTarget): Effect.Effect<{
    playerId: number;
    target: ObservedTarget["target"];
    stillCurrent: Effect.Effect<boolean>;
  } | null>;
  authenticate(request: Request): string | null;
  reads: HostReads;
  events(signal?: AbortSignal): AsyncGenerator<StudioEvent, void, unknown>;
  live(signal?: AbortSignal): AsyncGenerator<LiveEvent, void, unknown>;
};

type Services = {
  readonly operations: ServiceUse<Civ7Operations>;
  readonly reader: ServiceUse<PlayReader>;
};
type LocalPlugin = ServerInternalPluginDefinition<
  "civ7",
  Services,
  Router<ServerPluginContext<Services>>,
  [],
  Record<never, never>
>;

export const civ7Local: PluginFactory<LocalOptions, LocalPlugin> =
  defineServerInternalPlugin.factory<LocalOptions>()(
    ({ operations: service, reader, identifyReader, authenticate, reads, events, live }) => {
      const services = { operations: useService(service), reader: useService(reader) };
      type Context = ServerPluginContext<typeof services>;
      const impl = implementServerInternalPlugin(contract)
        .$context<Context>()
        .use(async ({ context, next }) => {
          const actor = authenticate(context.request);
          if (!actor) throw new ORPCError("UNAUTHORIZED");
          return next({ context: { actor } });
        });
      const current = (context: Context & { actor: string }) =>
        context.clients.operations.withInvocation({ invocation: { actor: context.actor } });
      const router = impl.router({
        saveDeploy: {
          checkInstallation: impl.saveDeploy.checkInstallation.effect(function* ({
            context,
            input,
          }) {
            return yield* current(context).saveDeploy.checkInstallation(input);
          }),
          start: impl.saveDeploy.start.effect(function* ({ context, input }) {
            return yield* current(context).saveDeploy.start(input);
          }),
          status: impl.saveDeploy.status.effect(function* ({ context, input }) {
            return yield* current(context).saveDeploy.status(input);
          }),
        },
        runInGame: {
          start: impl.runInGame.start.effect(function* ({ context, input }) {
            return yield* current(context).runInGame.start(input);
          }),
          status: impl.runInGame.status.effect(function* ({ context, input }) {
            return yield* current(context).runInGame.status(input);
          }),
          cancel: impl.runInGame.cancel.effect(function* ({ context, input }) {
            return yield* current(context).runInGame.cancel(input);
          }),
          diagnostics: impl.runInGame.diagnostics.effect(function* ({ context, input }) {
            return yield* current(context).runInGame.diagnostics(input);
          }),
        },
        operations: {
          current: impl.operations.current.effect(function* ({ context, input }) {
            return yield* current(context).operations.current(input);
          }),
        },
        restart: {
          target: impl.restart.target.effect(function* ({ context, input }) {
            return yield* current(context).session.restartTarget(input);
          }),
          send: impl.restart.send.effect(function* ({ context, input }) {
            return yield* current(context).session.sendRestart(input);
          }),
          receipt: impl.restart.receipt.effect(function* ({ context, input }) {
            return yield* current(context).session.restartReceipt(input);
          }),
        },
        begin: {
          prepare: impl.begin.prepare.effect(function* ({ context, input }) {
            return yield* current(context).session.prepareBegin(input);
          }),
          send: impl.begin.send.effect(function* ({ context, input }) {
            return yield* current(context).session.sendBegin(input);
          }),
          receipt: impl.begin.receipt.effect(function* ({ context, input }) {
            return yield* current(context).session.beginReceipt(input);
          }),
        },
        exit: {
          prepare: impl.exit.prepare.effect(function* ({ context, input }) {
            return yield* current(context).exit.prepare(input);
          }),
          send: impl.exit.send.effect(function* ({ context, input }) {
            return yield* current(context).exit.send(input);
          }),
          receipt: impl.exit.receipt.effect(function* ({ context, input }) {
            return yield* current(context).exit.receipt(input);
          }),
        },
        returnToMenu: {
          prepare: impl.returnToMenu.prepare.effect(function* ({ context, input }) {
            return yield* current(context).session.prepareReturnToMenu(input);
          }),
          send: impl.returnToMenu.send.effect(function* ({ context, input }) {
            return yield* current(context).session.sendReturnToMenu(input);
          }),
          receipt: impl.returnToMenu.receipt.effect(function* ({ context, input }) {
            return yield* current(context).session.returnToMenuReceipt(input);
          }),
        },
        start: {
          prepare: impl.start.prepare.effect(function* ({ context, input }) {
            return yield* current(context).start.prepare(input);
          }),
          send: impl.start.send.effect(function* ({ context, input }) {
            return yield* current(context).start.send(input);
          }),
          receipt: impl.start.receipt.effect(function* ({ context, input }) {
            return yield* current(context).start.receipt(input);
          }),
        },
        autoplay: {
          status: impl.autoplay.status.effect(function* ({ context, input }) {
            return yield* current(context).autoplay.status(input);
          }),
          configure: impl.autoplay.configure.effect(function* ({ context, input }) {
            return yield* current(context).autoplay.configure(input);
          }),
          start: impl.autoplay.start.effect(function* ({ context, input }) {
            return yield* current(context).autoplay.start(input);
          }),
          startReceipt: impl.autoplay.startReceipt.effect(function* ({ context, input }) {
            return yield* current(context).autoplay.startReceipt(input);
          }),
          stop: impl.autoplay.stop.effect(function* ({ context, input }) {
            return yield* current(context).autoplay.stop(input);
          }),
        },
        authoring: {
          mapConfigs: impl.authoring.mapConfigs.handler(async ({ errors }) => {
            try {
              return await reads.mapConfigs();
            } catch {
              throw errors.SERVICE_UNAVAILABLE();
            }
          }),
        },
        control: {
          reportedSeeds: impl.control.reportedSeeds.effect(function* ({ context, input, errors }) {
            const unavailable = Effect.fail(errors.SERVICE_UNAVAILABLE());
            const viewer = yield* identifyReader(input.observedTarget);
            if (!viewer) return yield* unavailable;
            const { playerId, target } = viewer;
            const requestId = crypto.randomUUID();
            const result = yield* context.clients.reader
              .withInvocation({
                invocation: { actor: context.actor, playerId, target, permissions: ["read"] },
              })
              .map.summary({ requestId });
            if (result.status !== "confirmed" || result.requestId !== requestId)
              return yield* unavailable;
            const { mapSeed, gameSeed, turn, target: observed } = result.value;
            const observedAt = new Date().toISOString();
            if (
              observed.realm !== target.realm ||
              observed.boot !== target.boot ||
              observed.epoch !== target.epoch ||
              !(yield* viewer.stillCurrent)
            )
              return yield* unavailable;
            return { observedTarget: input.observedTarget, observedAt, turn, mapSeed, gameSeed };
          }),
          setupCatalog: impl.control.setupCatalog.handler(async ({ errors }) => {
            try {
              return await reads.setupCatalog({});
            } catch {
              throw errors.SERVICE_UNAVAILABLE();
            }
          }),
          savedConfigs: impl.control.savedConfigs.handler(async ({ errors }) => {
            try {
              return await reads.savedConfigs({});
            } catch {
              throw errors.SERVICE_UNAVAILABLE();
            }
          }),
        },
        studio: {
          eventsWatch: impl.studio.eventsWatch.handler(({ signal }) => events(signal)),
          liveWatch: impl.studio.liveWatch.handler(({ signal }) => live(signal)),
        },
      });
      return { capability: "civ7", routeBase: "/rpc", services, internal: () => router };
    }
  );
