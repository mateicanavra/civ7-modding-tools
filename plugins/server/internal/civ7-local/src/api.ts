import "@habitat-ai/sdk/plugins/server/effect";
import type { Civ7Operations } from "@civ7/operations/client";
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
import { operations, runInGame, saveDeploy } from "./actions.js";
import { autoplay } from "./autoplay.js";
import { type HostReads, type LiveEvent, readContract, type StudioEvent } from "./reads.js";

export type { HostReads, LiveEvent, StudioEvent } from "./reads.js";

// Only these caller contracts are mounted. Services supply the bound handlers.
const contract = {
  saveDeploy,
  runInGame,
  operations,
  autoplay,
  ...readContract,
};

export type LocalContract = typeof contract;

type LocalOptions = {
  operations: Civ7Operations;
  authenticate(request: Request): string | null;
  reads: HostReads;
  events(signal?: AbortSignal): AsyncGenerator<StudioEvent, void, unknown>;
  live(signal?: AbortSignal): AsyncGenerator<LiveEvent, void, unknown>;
};

type Services = { readonly operations: ServiceUse<Civ7Operations> };
type LocalPlugin = ServerInternalPluginDefinition<
  "civ7",
  Services,
  Router<ServerPluginContext<Services>>,
  [],
  Record<never, never>
>;

export const civ7Local: PluginFactory<LocalOptions, LocalPlugin> =
  defineServerInternalPlugin.factory<LocalOptions>()(
    ({ operations: service, authenticate, reads, events, live }) => {
      const services = { operations: useService(service) };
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
          recipeDag: impl.authoring.recipeDag.handler(async ({ input, errors }) => {
            try {
              return await reads.recipeDag(input);
            } catch (cause) {
              if (cause instanceof Error && cause.name === "RecipeDagNotFound")
                throw errors.NOT_FOUND();
              throw errors.SERVICE_UNAVAILABLE();
            }
          }),
        },
        control: {
          setupConfig: impl.control.setupConfig.handler(async ({ errors }) => {
            try {
              return await reads.setupConfig({});
            } catch {
              throw errors.SERVICE_UNAVAILABLE();
            }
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
