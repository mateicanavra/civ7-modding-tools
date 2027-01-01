import { createSharedController } from "@civ7/controller-link";
import { Context, Effect, Tracer } from "effect";
import { expect, it, vi } from "vitest";
import { createStudioStart } from "../../src/runtime/adapters/studio-start.js";
import { desiredScript, installed, request, requestId } from "./studio-fixture.js";

type Evidence = Parameters<
  ReturnType<typeof createSharedController>["shell"]["setupApply"]
>[0]["expected"];

const target = { realm: "shell", boot: "shell-a", epoch: 3 } as const;
const ready: Evidence = {
  mapScript: desiredScript,
  mapSize: "MAPSIZE_STANDARD",
  mapSeed: -456,
  gameSeed: 789,
  revision: 7,
  playerCount: 6,
  defaultPlayers: 8,
  human: true,
  step: "ready",
};
const human: Evidence = { ...ready, human: false, step: "human" };
const settings: Evidence = { ...human, revision: 5, step: "settings", mapSeed: 1 };

function matched<const T>(value: T) {
  return Effect.succeed({ status: "matched", target, requestId, value } as const);
}
function fixture(
  initial: Evidence = settings,
  savedConfigs?: Parameters<typeof createStudioStart>[1]
) {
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
  const adapter = createStudioStart(accessor, savedConfigs);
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

it("pins one shell and accepts a settled roster at the setter revision before taking slot zero", async () => {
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
      playerCount: 6,
      gameOptions: {},
      mapOptions: {},
      playerOptions: [],
    },
  });
  expect(f.apply).not.toHaveBeenCalled();
  f.inspect
    .mockReturnValueOnce(matched({ kind: "observed", evidence: { ...human, revision: 6 } }))
    .mockReturnValueOnce(matched({ kind: "observed", evidence: ready }));
  const result = session.apply?.(installed);
  expect(await result).toEqual({ setupWrites: "observed", ready: true });
  expect(f.apply.mock.calls.map(([call]) => call.expected)).toEqual([
    settings,
    { ...human, revision: 6 },
  ]);
  expect(f.inspect).toHaveBeenCalledTimes(3);
  expect(f.host).not.toHaveBeenCalled();
  expect(await session.hostStart(installed)).toBe("returned-true");
  expect(f.host).toHaveBeenCalledWith({ ...f.inspect.mock.calls[0][0], expected: ready });
  expect(await session.hostStart(installed)).toBe("withheld");
  expect(f.host).toHaveBeenCalledTimes(1);
  expect(f.accessor).toHaveBeenCalledTimes(1);
});

it("requires progress on the first read and never hosts from a later frame", async () => {
  const f = fixture();
  const session = await f.prepare();
  f.inspect.mockReturnValue(matched({ kind: "observed", evidence: { ...settings, revision: 6 } }));
  const result = session.apply?.(installed);
  expect(await result).toEqual({ ready: false, setupWrites: "observed" });
  f.inspect.mockReturnValue(matched({ kind: "observed", evidence: ready }));
  expect(f.inspect).toHaveBeenCalledTimes(2);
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
    const report = vi.fn();
    const session = await f.adapter.forAttempt().prepare({ ...request, report });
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
    expect(report).not.toHaveBeenCalledWith(
      expect.objectContaining({ preHostSetup: expect.anything() })
    );
    expect(f.inspect).toHaveBeenCalledTimes(2);
    expect(f.apply).toHaveBeenCalledTimes(1);
    expect(f.host).not.toHaveBeenCalled();
    expect(f.ping).toHaveBeenCalledTimes(1);
  }
);

it.each(["lost", "void", "false", "refused"] as const)(
  "omits setup on ready and keeps %s host separate from observation",
  async (kind) => {
    const f = fixture(ready);
    const session = await f.prepare();
    expect(session.apply).toBeUndefined();
    if (kind === "lost")
      f.host.mockReturnValue(Effect.succeed({ status: "indeterminate" } as const));
    else if (kind === "void")
      f.host.mockReturnValue(matched({ kind: "unknown", returned: "void" }));
    else if (kind === "false")
      f.host.mockReturnValue(matched({ kind: "returned", accepted: false }));
    else f.host.mockReturnValue(matched({ kind: "refused", reason: "unavailable" }));
    expect(await session.hostStart(installed)).toBe(
      kind === "lost" || kind === "void"
        ? "unknown"
        : kind === "false"
          ? "returned-false"
          : "withheld"
    );
    expect(await session.hostStart(installed)).toBe("withheld");
    expect(session.readSetup).toBeUndefined();
    expect(session.readRuntime).toBeUndefined();
    expect(session.readFreshLog).toBeUndefined();
    expect(f.host).toHaveBeenCalledTimes(1);
    expect(f.inspect).toHaveBeenCalledTimes(1);
  }
);

const savedConfig = {
  id: "river-trial",
  displayName: "River Trial",
  fileName: "River Trial.Civ7Cfg",
};
const selection = {
  ...request,
  launchEnvelope: {
    ...request.launchEnvelope,
    worldSettings: { mapSize: "MAPSIZE_LARGE", playerCount: 10 },
    seed: -1486618096,
    gameSeed: -1486618097,
    setupConfig: {
      savedConfig,
      gameOptions: { Ruleset: "RULESET_STANDARD", Difficulty: "DIFFICULTY_DEITY" },
      mapOptions: { StartPosition: "START_POSITION_STANDARD" },
      playerOptions: [{ playerId: 9, options: { PlayerLeader: "LEADER_AUGUSTUS" } }],
    },
  },
};
function inventory(file = savedConfig) {
  return {
    ok: true as const,
    observedAt: "now",
    configurations: [
      {
        ...file,
        summary: { playerCount: 4 },
        gameOptions: { Difficulty: "DIFFICULTY_PRINCE" },
        mapOptions: {},
        playerOptions: [],
      },
    ],
  };
}
it("applies a listed saved setup and explicit Large overrides once in dependency order", async () => {
  const report = vi.fn();
  const list = vi.fn(async () => inventory());
  const f = fixture({ ...settings, step: "saved" }, list);
  const session = await f.adapter.forAttempt().prepare({ ...selection, report });
  const { seed, gameSeed, worldSettings, setupConfig } = selection.launchEnvelope;
  const choices = [
    { parameter: "Ruleset", value: "RULESET_STANDARD" },
    { parameter: "Difficulty", value: "DIFFICULTY_DEITY" },
    { parameter: "StartPosition", value: "START_POSITION_STANDARD" },
    { parameter: "PlayerLeader", playerId: 9, value: "LEADER_AUGUSTUS" },
  ];
  const observed = { ...worldSettings, mapSeed: seed, gameSeed, choices };
  const final: Evidence = { ...ready, ...observed, defaultPlayers: 10, saved: true };
  for (const evidence of [
    { ...settings, step: "rules" as const, saved: true },
    { ...settings, saved: true },
    { ...final, step: "human" as const, human: false, choices: choices.slice(0, 1) },
    { ...final, step: "options" as const, choices: choices.slice(0, 1) },
    final,
  ])
    f.inspect.mockReturnValueOnce(matched({ kind: "observed", evidence }));
  expect(await session.apply?.(installed)).toEqual({ setupWrites: "observed", ready: true });
  expect(list).toHaveBeenCalledTimes(2);
  expect(f.apply.mock.calls.map(([call]) => call.expected.step)).toEqual([
    "saved",
    "rules",
    "settings",
    "human",
    "options",
  ]);
  expect(f.inspect).toHaveBeenCalledTimes(6);
  expect(report).toHaveBeenCalledWith({ preHostSetup: observed });
  expect(f.host).not.toHaveBeenCalled();
  expect(await session.hostStart(installed)).toBe("returned-true");
  expect(f.host).toHaveBeenCalledWith({
    requestId,
    target,
    expected: final,
    setup: { ...setupConfig, ...worldSettings, mapScript: desiredScript, mapSeed: seed, gameSeed },
  });
  await session.apply?.(installed);
  expect(await session.hostStart(installed)).toBe("withheld");
  expect(f.host).toHaveBeenCalledTimes(1);
  expect(f.apply).toHaveBeenCalledTimes(5);
});

it("rejects colliding saved slugs before inspect and a disappeared file before load", async () => {
  const other = inventory({
    ...savedConfig,
    displayName: "River-Trial",
    fileName: "River-Trial.Civ7Cfg",
  });
  const list = vi.fn(async () => other);
  const f = fixture({ ...settings, step: "saved" }, list);
  const report = vi.fn();
  const attempt = f.adapter.forAttempt();
  await expect(attempt.prepare({ ...selection, report })).rejects.toThrow();
  expect(f.ping).not.toHaveBeenCalled();
  list.mockResolvedValueOnce(inventory());
  const session = await attempt.prepare({ ...selection, report });
  expect(await session.apply?.(installed)).toEqual({ setupWrites: "none", ready: false });
  expect(report).toHaveBeenCalledWith({ setupIssue: { check: "saved-config" } });
  expect(f.apply).not.toHaveBeenCalled();
  expect(await session.hostStart(installed)).toBe("withheld");
});

it("preserves the exact rejected parameter on a partial write and never hosts", async () => {
  const f = fixture();
  const report = vi.fn();
  const setupIssue = { check: "option-choice", parameter: "StartPosition" } as const;
  const session = await f.adapter.forAttempt().prepare({ ...request, report });
  f.apply.mockReturnValueOnce(matched({ kind: "partial", setupWrites: "observed", ...setupIssue }));
  expect(await session.apply?.(installed)).toEqual({ setupWrites: "observed", ready: false });
  expect(report).toHaveBeenCalledWith({ setupIssue });
  expect(await session.hostStart(installed)).toBe("withheld");
  expect(f.host).not.toHaveBeenCalled();
});
