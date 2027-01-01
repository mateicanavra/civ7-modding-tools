import { createSharedController } from "@civ7/controller-link";
import { Effect } from "effect";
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
    const start = createInstalledStart(() => controller, {
      directory: "/unused",
      path: "/unused",
      dev: 0n,
      ino: 0n,
    });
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
  const start = createInstalledStart(() => controller, {
    directory: "/unused",
    path: "/unused",
    dev: 0n,
    ino: 0n,
  });
  const session = await start.bind(
    {
      ...input,
      action: "start",
      inventoryDigest: "a".repeat(64),
      expectedTarget: { mapScript, serverInstanceId: "daemon", target },
    },
    mapScript,
    verify
  );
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
