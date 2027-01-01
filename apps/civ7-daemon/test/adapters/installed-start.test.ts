import { createSharedController } from "@civ7/controller-link";
import { Context, Effect, Tracer } from "effect";
import { expect, it, vi } from "vitest";
import { createInstalledStart } from "../../src/runtime/adapters/installed-start.js";

const input = {
  requestId: "draft-A",
  modId: "other-map",
  mapSize: "MAPSIZE_LARGE",
  mapSeed: -1486618096,
  gameSeed: -1486618097,
};
const mapScript = "{other-map}/maps/other.js";
const target = { realm: "shell", boot: "shell-a", epoch: 3 } as const;

const mods = { directory: "/unused", path: "/unused", dev: 0n, ino: 0n };
const request = {
  ...input,
  action: "start",
  inventoryDigest: "a".repeat(64),
  expectedTarget: { mapScript, serverInstanceId: "daemon", target },
} as const;

it.each(["verified", "legacy", "wrong-id", "replaced-shell"])(
  "only reports named inspection refusals from the pinned read (%s)",
  async (mode) => {
    const controller = createSharedController({
      execute: () => Effect.die("Unexpected transport"),
    });
    const ping = vi.spyOn(controller.instance, "ping").mockReturnValue(
      Effect.succeed({
        status: "matched",
        target,
        requestId: input.requestId,
        value: { kind: "shell" },
      } as const)
    );
    const value = {
      kind: "refused",
      reason: "unavailable",
      ...(mode === "legacy" ? {} : { check: "size-defaults" as const }),
    } as const;
    const inspect = vi.spyOn(controller.shell, "namedInspect").mockReturnValue(
      Effect.succeed({
        status: "matched",
        requestId: mode === "wrong-id" ? "other" : input.requestId,
        target: mode === "replaced-shell" ? { ...target, boot: "shell-b" } : target,
        value,
      } as const)
    );
    const apply = vi.spyOn(controller.shell, "namedApply");
    const host = vi.spyOn(controller.shell, "namedHost");
    const start = createInstalledStart(() => controller, mods).forAttempt();
    expect(await start.prepare(input, mapScript)).toEqual(
      mode === "verified" || mode === "legacy"
        ? { kind: "refused", reason: mode === "legacy" ? "shell-unavailable" : "size-defaults" }
        : null
    );
    expect(ping).toHaveBeenCalledTimes(1);
    expect(inspect).toHaveBeenCalledTimes(1);
    expect(apply).not.toHaveBeenCalled();
    expect(host).not.toHaveBeenCalled();
  }
);

type Evidence = Parameters<
  ReturnType<typeof createSharedController>["shell"]["namedApply"]
>[0]["expected"];
const human: Evidence = {
  mapScript,
  mapSize: input.mapSize,
  mapSeed: input.mapSeed,
  gameSeed: input.gameSeed,
  revision: 5,
  playerCount: 10,
  defaultPlayers: 10,
  human: false,
  step: "human",
};
const ready: Evidence = { ...human, human: true, step: "ready" };
const before: Evidence = { ...human, revision: 4, mapSeed: 1, playerCount: 6, step: "settings" };
function matched<const T>(value: T) {
  return Effect.succeed({ status: "matched", requestId: input.requestId, target, value } as const);
}

async function bind() {
  const controller = createSharedController({ execute: () => Effect.die("Unexpected transport") });
  vi.spyOn(controller.instance, "ping").mockReturnValue(matched({ kind: "shell" }));
  const inspect = vi
    .spyOn(controller.shell, "namedInspect")
    .mockReturnValueOnce(matched({ kind: "observed", evidence: before }))
    .mockReturnValue(matched({ kind: "observed", evidence: ready }));
  const apply = vi
    .spyOn(controller.shell, "namedApply")
    .mockReturnValue(matched({ kind: "applied", revision: 5 }));
  const host = vi
    .spyOn(controller.shell, "namedHost")
    .mockReturnValue(matched({ kind: "returned", accepted: true }));
  const verify = vi.fn(async () => true);
  const start = createInstalledStart(() => controller, mods).forAttempt();
  const session = await start.bind(request, mapScript, verify);
  if (!session?.apply) throw new Error("Expected a settings change");
  return { inspect, apply, host, verify, change: session.apply, launch: session.hostStart };
}

it("takes one exact read per applied step when the resized roster settles at setter exit", async () => {
  const f = await bind();
  f.inspect.mockReturnValueOnce(matched({ kind: "observed", evidence: human }));
  expect(await f.change()).toEqual({ setupWrites: "observed", ready: true });
  expect(f.inspect).toHaveBeenCalledTimes(3);
  expect(f.apply.mock.calls.map(([call]) => call.expected)).toEqual([before, human]);
  expect(f.host).not.toHaveBeenCalled();
  expect(await f.launch()).toBe("returned-true");
  expect(f.host.mock.calls[0][0].expected).toEqual(ready);
  expect(f.verify).toHaveBeenCalledTimes(3);
  expect(await f.launch()).toBe("withheld");
  expect(f.host).toHaveBeenCalledTimes(1);
});

it.each([
  { ...human, step: "settings", playerCount: 6 },
  { ...human, step: "settings", mapSeed: 1, revision: 6 },
  ready,
] satisfies Evidence[])(
  "stops on the first stale settings or unexpected slot read %j",
  async (evidence) => {
    const f = await bind();
    f.inspect.mockReturnValueOnce(matched({ kind: "observed", evidence }));
    expect(await f.change()).toEqual({ setupWrites: "observed", ready: false });
    expect(f.inspect).toHaveBeenCalledTimes(2);
    expect(f.apply).toHaveBeenCalledTimes(1);
    expect(await f.launch()).toBe("withheld");
    expect(f.host).not.toHaveBeenCalled();
  }
);

it("keeps each sampled Start parent across installation reads without carrying request authority", async () => {
  const controller = createSharedController({ execute: () => Effect.die("Unexpected transport") });
  const adapter = createInstalledStart(() => controller, mods);
  const authority = Context.Service<string>("test/request-authority");
  const seen: [string, string | undefined][] = [];
  function record<const T>(operation: string, value: T) {
    return Effect.gen(function* () {
      const context = yield* Effect.context<never>();
      expect(Context.getOrUndefined(context, authority)).toBeUndefined();
      seen.push([operation, Context.getOrUndefined(context, Tracer.ParentSpan)?.spanId]);
      return yield* matched(value);
    });
  }
  vi.spyOn(controller.instance, "ping").mockReturnValue(record("ping", { kind: "shell" }));
  const settings = record("inspect", { kind: "observed", evidence: { ...before, human: true } });
  vi.spyOn(controller.shell, "namedInspect")
    .mockReturnValueOnce(settings)
    .mockReturnValueOnce(settings)
    .mockReturnValue(record("inspect", { kind: "observed", evidence: ready }));
  vi.spyOn(controller.shell, "namedApply").mockReturnValue(
    record("apply", { kind: "applied", revision: 5 })
  );
  vi.spyOn(controller.shell, "namedHost").mockReturnValue(
    record("host", { kind: "returned", accepted: true })
  );
  const capture = Effect.sync(() => adapter.forAttempt()).pipe(
    Effect.provideService(authority, "request-only")
  );
  const [prepare, first] = await Effect.runPromise(
    Effect.all([capture, Effect.currentSpan]).pipe(Effect.withSpan("start.prepare"))
  );
  expect(await prepare.prepare(input, mapScript)).toEqual(target);
  const [send, second] = await Effect.runPromise(
    Effect.all([capture, Effect.currentSpan]).pipe(Effect.withSpan("start.send"))
  );
  const session = await send.bind(request, mapScript, async () => true);
  expect(await session?.apply?.()).toEqual({ setupWrites: "observed", ready: true });
  expect(await session?.hostStart()).toBe("returned-true");
  expect(await session?.hostStart()).toBe("withheld");
  const unsampled = await Effect.runPromise(
    Effect.withParentSpan(
      capture,
      Tracer.externalSpan({ traceId: "1".repeat(32), spanId: "2".repeat(16), sampled: false })
    )
  );
  expect(await unsampled.prepare(input, mapScript)).toEqual(target);
  expect(seen).toEqual([
    ["ping", first.spanId],
    ["inspect", first.spanId],
    ["ping", second.spanId],
    ["inspect", second.spanId],
    ["apply", second.spanId],
    ["inspect", second.spanId],
    ["host", second.spanId],
    ["ping", undefined],
    ["inspect", undefined],
  ]);
});
