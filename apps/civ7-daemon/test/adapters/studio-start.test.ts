import { createSharedController } from "@civ7/controller-link";
import { Context, Effect, Tracer } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import { createStudioStart } from "../../src/runtime/adapters/studio-start.js";

type Attempt = ReturnType<ReturnType<typeof createStudioStart>["forAttempt"]>;
type Request = Parameters<Attempt["prepare"]>[0];
type Evidence = Parameters<
  ReturnType<typeof createSharedController>["shell"]["setupApply"]
>[0]["expected"];

const requestId = "draft-A";
const target = { realm: "shell", boot: "shell-a", epoch: 3 } as const;
const desiredScript = "{mod-swooper-studio-run}/maps/studio-run.js";
const request: Request = {
  correlation: {
    requestId,
    runArtifactId: "run-a",
    generationManifestDigest: "manifest",
    launchEnvelopeDigest: "envelope",
    canonicalConfigDigest: "config",
  },
  desiredScript,
  playerIds: [0, 1, 2, 3, 4, 5],
  launchEnvelope: {
    seed: -456,
    gameSeed: 789,
    worldSettings: { mapSize: "MAPSIZE_STANDARD", playerCount: 6 },
    setupConfig: { gameOptions: {}, mapOptions: {}, playerOptions: [] },
    canonicalConfig: {
      id: "studio-current",
      name: "Current",
      description: "Draft",
      recipe: "standard",
      sortIndex: 0,
      latitudeBounds: { topLatitude: 80, bottomLatitude: -80 },
      config: {},
    },
  },
};
const installed = {
  correlation: request.correlation,
  deployedModId: "mod-swooper-studio-run",
  deployedModDigest: "tree",
  materialization: { mapScript: desiredScript },
};
const ready: Evidence = {
  mapScript: desiredScript,
  mapSize: "MAPSIZE_STANDARD",
  mapSeed: -456,
  gameSeed: 789,
  revision: 7,
  human: true,
  step: "ready",
};
const human: Evidence = { ...ready, human: false, step: "human" };
const settings: Evidence = { ...human, revision: 5, step: "settings", mapSeed: 1 };

function matched<const T>(value: T) {
  return Effect.succeed({ status: "matched", target, requestId, value } as const);
}
function fixture(initial: Evidence = settings) {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const controller = createSharedController({ execute: () => Effect.die("Unexpected transport") });
  const accessor = vi.fn(() => controller);
  const ping = vi.spyOn(controller.instance, "ping").mockReturnValue(matched({ kind: "shell" }));
  const inspect = vi
    .spyOn(controller.shell, "setupInspect")
    .mockReturnValue(matched({ kind: "observed", evidence: initial }));
  const apply = vi
    .spyOn(controller.shell, "setupApply")
    .mockImplementation(({ expected }) =>
      matched({ kind: "applied", revision: expected.step === "settings" ? 6 : 7 })
    );
  const host = vi
    .spyOn(controller.shell, "hostStart")
    .mockReturnValue(matched({ kind: "returned", accepted: true }));
  const adapter = createStudioStart(accessor);
  return {
    adapter,
    accessor,
    ping,
    inspect,
    apply,
    host,
    prepare: () => adapter.forAttempt().prepare(request),
  };
}

afterEach(() => {
  vi.useRealTimers();
});

it("binds only sampled tracing for the attempt, even after admission has ended", async () => {
  const f = fixture(ready);
  const authority = Context.Service<string>("test/request-authority");
  const bind = Effect.sync(() => f.adapter.forAttempt()).pipe(
    Effect.provideService(authority, "request-only")
  );
  const [attempt, parent] = await Effect.runPromise(
    Effect.all([bind, Effect.currentSpan]).pipe(Effect.withSpan("admission"))
  );
  const unsampled = await Effect.runPromise(
    Effect.withParentSpan(
      bind,
      Tracer.externalSpan({ traceId: "1".repeat(32), spanId: "2".repeat(16), sampled: false })
    )
  );
  expect(parent.status._tag).toBe("Ended");
  expect(f.accessor).not.toHaveBeenCalled();
  const seen: (string | undefined)[] = [];
  f.host.mockReturnValue(
    Effect.gen(function* () {
      const context = yield* Effect.context<never>();
      expect(Context.getOrUndefined(context, authority)).toBeUndefined();
      seen.push(Context.getOrUndefined(context, Tracer.ParentSpan)?.spanId);
      return yield* matched({ kind: "returned", accepted: true });
    })
  );
  for (const bound of [unsampled, attempt]) {
    const session = await bound.prepare(request);
    expect(await session.hostStart(installed)).toBe("returned-true");
  }
  expect(seen).toEqual([undefined, parent.spanId]);
});

it("pins one shell and waits for a revision different from setter exit before taking slot zero", async () => {
  const f = fixture();
  expect(f.accessor).not.toHaveBeenCalled();
  const session = await f.prepare();
  expect(f.ping).toHaveBeenCalledWith({ realm: "shell", requestId });
  expect(f.inspect).toHaveBeenCalledWith({
    requestId,
    target,
    setup: {
      mapScript: desiredScript,
      mapSize: "MAPSIZE_STANDARD",
      mapSeed: -456,
      gameSeed: 789,
      playerIds: [0, 1, 2, 3, 4, 5],
    },
  });
  expect(f.apply).not.toHaveBeenCalled();
  f.inspect
    .mockReturnValueOnce(matched({ kind: "observed", evidence: { ...human, revision: 6 } }))
    .mockReturnValueOnce(matched({ kind: "observed", evidence: human }))
    .mockReturnValueOnce(matched({ kind: "observed", evidence: ready }));
  const result = session.apply?.(installed);
  await vi.advanceTimersByTimeAsync(49);
  expect(f.apply).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(await result).toEqual({ setupWrites: "observed", ready: true });
  expect(f.apply.mock.calls.map(([call]) => call.expected)).toEqual([settings, human]);
  expect(f.inspect).toHaveBeenCalledTimes(4);
  expect(f.host).not.toHaveBeenCalled();
  expect(await session.hostStart(installed)).toBe("returned-true");
  expect(f.host).toHaveBeenCalledWith({ ...f.inspect.mock.calls[0][0], expected: ready });
  expect(await session.hostStart(installed)).toBe("withheld");
  expect(f.host).toHaveBeenCalledTimes(1);
  expect(f.accessor).toHaveBeenCalledTimes(1);
});

it("stops after five same-revision samples and never hosts from a later frame", async () => {
  const f = fixture();
  const session = await f.prepare();
  f.inspect.mockReturnValue(matched({ kind: "observed", evidence: { ...human, revision: 6 } }));
  const result = session.apply?.(installed);
  await vi.advanceTimersByTimeAsync(750);
  expect(await result).toEqual({ ready: false, setupWrites: "observed" });
  f.inspect.mockReturnValue(matched({ kind: "observed", evidence: ready }));
  await vi.advanceTimersByTimeAsync(5000);
  expect(f.inspect).toHaveBeenCalledTimes(6);
  expect(f.apply).toHaveBeenCalledTimes(1);
  expect(await session.hostStart(installed)).toBe("withheld");
  expect(f.host).not.toHaveBeenCalled();
});

it.each(["possible", "observed", "lost", "refused"] as const)(
  "preserves %s setup exposure without retrying",
  async (kind) => {
    const f = fixture();
    const session = await f.prepare();
    if (kind === "lost")
      f.apply.mockReturnValue(Effect.succeed({ status: "indeterminate" } as const));
    else if (kind === "refused")
      f.apply.mockReturnValue(matched({ kind: "refused", reason: "unavailable" }));
    else f.apply.mockReturnValue(matched({ kind: "partial", setupWrites: kind }));
    expect(await session.apply?.(installed)).toEqual({
      ready: false,
      setupWrites: kind === "lost" ? "possible" : kind === "refused" ? "none" : kind,
    });
    await session.apply?.(installed);
    await vi.runAllTimersAsync();
    expect(await session.hostStart(installed)).toBe("withheld");
    expect(f.apply).toHaveBeenCalledTimes(1);
    expect(f.inspect).toHaveBeenCalledTimes(1);
    expect(f.host).not.toHaveBeenCalled();
  }
);

it("preserves prior settings writes on a lost human reply and never rediscovers a target", async () => {
  const f = fixture();
  const session = await f.prepare();
  f.inspect.mockReturnValue(matched({ kind: "observed", evidence: human }));
  f.apply
    .mockReturnValueOnce(matched({ kind: "applied", revision: 6 }))
    .mockReturnValueOnce(Effect.succeed({ status: "indeterminate" } as const));
  expect(await session.apply?.(installed)).toEqual({ ready: false, setupWrites: "observed" });
  expect(f.apply).toHaveBeenCalledTimes(2);
  expect(f.ping).toHaveBeenCalledTimes(1);
  expect(await session.hostStart(installed)).toBe("withheld");
  expect(f.host).not.toHaveBeenCalled();
});

it("refuses an unavailable shell before preparation and a changed installation before either effect", async () => {
  const f = fixture();
  f.inspect.mockReturnValueOnce(Effect.succeed({ status: "unavailable" } as const));
  await expect(f.prepare()).rejects.toThrow();
  const session = await f.prepare();
  const other = { ...installed, correlation: { ...installed.correlation, requestId: "B" } };
  expect(await session.apply?.(other)).toEqual({ setupWrites: "none", ready: false });
  expect(f.apply).not.toHaveBeenCalled();
  f.inspect.mockReturnValueOnce(matched({ kind: "observed", evidence: ready }));
  expect(await (await f.prepare()).hostStart(other)).toBe("withheld");
  expect(f.host).not.toHaveBeenCalled();
});

it.each(["unavailable", "replacement", "wrong seed", "changed human"] as const)(
  "stops on %s after settings instead of waiting for another shell",
  async (mode) => {
    const f = fixture();
    const session = await f.prepare();
    if (mode === "unavailable")
      f.inspect.mockReturnValueOnce(Effect.succeed({ status: "unavailable" } as const));
    if (mode === "replacement")
      f.inspect.mockReturnValueOnce(
        Effect.succeed({
          status: "matched",
          requestId,
          target: { ...target, boot: "B", epoch: 4 },
          value: { kind: "observed", evidence: human },
        } as const)
      );
    if (mode === "wrong seed")
      f.inspect.mockReturnValueOnce(
        matched({ kind: "observed", evidence: { ...settings, revision: 7 } })
      );
    if (mode === "changed human")
      f.inspect.mockReturnValueOnce(matched({ kind: "observed", evidence: ready }));
    expect(await session.apply?.(installed)).toEqual({ ready: false, setupWrites: "observed" });
    expect(await session.hostStart(installed)).toBe("withheld");
    expect(f.inspect).toHaveBeenCalledTimes(2);
    expect(f.apply).toHaveBeenCalledTimes(1);
    expect(f.host).not.toHaveBeenCalled();
    expect(f.ping).toHaveBeenCalledTimes(1);
  }
);

it.each(["lost", "false", "refused"] as const)(
  "omits setup on ready and keeps %s host separate from observation",
  async (kind) => {
    const f = fixture(ready);
    const session = await f.prepare();
    expect(session.apply).toBeUndefined();
    if (kind === "lost")
      f.host.mockReturnValue(Effect.succeed({ status: "indeterminate" } as const));
    else if (kind === "false")
      f.host.mockReturnValue(matched({ kind: "returned", accepted: false }));
    else f.host.mockReturnValue(matched({ kind: "refused", reason: "unavailable" }));
    expect(await session.hostStart(installed)).toBe(
      kind === "lost" ? "unknown" : kind === "false" ? "returned-false" : "withheld"
    );
    expect(await session.hostStart(installed)).toBe("withheld");
    expect(
      await Promise.all([session.readSetup(), session.readRuntime(), session.readFreshLog()])
    ).toEqual([null, null, null]);
    expect(f.host).toHaveBeenCalledTimes(1);
    expect(f.inspect).toHaveBeenCalledTimes(1);
  }
);
