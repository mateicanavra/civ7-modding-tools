import { createSharedController } from "@civ7/controller-link";
import { Effect } from "effect";
import { afterEach, expect, it, onTestFinished, vi } from "vitest";
import { lifecycleParticipant, observations } from "../../src/runtime/observations.js";

const target = { realm: "game" as const, boot: "document", epoch: 1 };
const identity = { serverInstanceId: "daemon", serverStartedAt: new Date(0).toISOString() };

function observed(turn: number, playerId = 2, current = target) {
  return {
    status: "matched",
    requestId: "read",
    target: current,
    value: {
      kind: "observed",
      evidence: {
        turn,
        playerId,
        isActive: true,
        turns: 5,
        isPaused: false,
        isPausedOrPending: false,
        observeAsPlayer: 2,
        returnAsPlayer: 0,
      },
    },
  } as const;
}

function fixture() {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const shutdown = new AbortController();
  onTestFinished(() => shutdown.abort());
  const controller = createSharedController({ execute: () => Effect.die("Unexpected operation") });
  const current = { ...target };
  const ping = vi.spyOn(controller.instance, "ping").mockImplementation(({ requestId }) =>
    Effect.succeed({
      status: "matched",
      requestId,
      target: { ...current },
      value: { kind: "observed", gameActive: true },
    } as const)
  );
  let turn = 0;
  const read = vi
    .spyOn(controller.game, "autoplayObserve")
    .mockImplementation(() => Effect.succeed(observed(++turn, 2, { ...current })));
  const panel = vi.spyOn(controller.game, "turnObserve");
  const watch = observations(identity, () => controller, shutdown.signal);
  return { ...watch, ping, read, panel, shutdown, current, controller };
}

afterEach(() => {
  vi.useRealTimers();
});

it("keeps passive events, unopened iterators and cancelled subscriptions off the game", async () => {
  const { events, publish, live, ping } = fixture();
  const passive = events();
  const unopened = live();
  expect((await passive.next()).value).toMatchObject({ type: "hello" });
  const next = passive.next();
  publish({
    type: "operation",
    key: { kind: "autoplay", requestId: "a" },
    observedAt: identity.serverStartedAt,
  });
  expect((await next).value).toMatchObject({ type: "operation" });
  expect((await live(AbortSignal.abort()).next()).done).toBe(true);
  await vi.advanceTimersByTimeAsync(6000);
  expect(ping).not.toHaveBeenCalled();
  await unopened.return();
  await passive.return();
});

it("reports the observed document without a panel or assigned player and drops it on error", async () => {
  const { live, ping, read, panel, current } = fixture();
  read.mockReturnValueOnce(Effect.succeed(observed(41, -1)));
  const stream = live();
  const first = await stream.next();
  expect(first.value).toEqual({
    type: "live-game",
    observedAt: expect.any(String),
    state: {
      status: "ok",
      observedTarget: { serverInstanceId: identity.serverInstanceId, target },
      turn: 41,
      autoplayActive: true,
      autoplayPaused: false,
      updatedAt: expect.any(String),
      failureCount: 0,
    },
  });
  expect(read).toHaveBeenCalledWith(expect.objectContaining({ target }));

  read.mockReturnValueOnce(Effect.succeed({ status: "unavailable" } as const));
  await vi.advanceTimersByTimeAsync(2000);
  const failed = await stream.next();
  expect(failed.value).toEqual({
    type: "live-game",
    observedAt: expect.any(String),
    state: {
      status: "error",
      error: "Game observation unavailable.",
      failureCount: 1,
      updatedAt: expect.any(String),
    },
  });

  current.boot = "replacement";
  current.epoch++;
  await vi.advanceTimersByTimeAsync(2000);
  const recovered = await stream.next();
  expect(recovered.value).toHaveProperty("state.observedTarget", {
    serverInstanceId: identity.serverInstanceId,
    target: current,
  });
  expect(read).toHaveBeenLastCalledWith(expect.objectContaining({ target: current }));
  expect(ping).toHaveBeenCalledTimes(3);
  expect(read).toHaveBeenCalledTimes(3);
  expect(panel).not.toHaveBeenCalled();
  await stream.return();
});

it("shares an in-flight autoplay read and counts failures once without overlapping or catching up", async () => {
  const { live, ping, read } = fixture();
  const held = Promise.withResolvers<void>();
  read.mockReturnValueOnce(
    Effect.promise(() => held.promise).pipe(Effect.andThen(Effect.die("unavailable")))
  );
  const a = live();
  const first = a.next();
  await vi.advanceTimersByTimeAsync(0);
  expect(read).toHaveBeenCalledTimes(1);
  const b = live();
  const joined = b.next();
  await vi.advanceTimersByTimeAsync(5000);
  expect(ping).toHaveBeenCalledTimes(1);
  expect(read).toHaveBeenCalledTimes(1);
  held.resolve();
  const failure = await first;
  expect(failure.value).toMatchObject({ state: { status: "error", failureCount: 1 } });
  expect(await joined).toEqual(failure);
  const recovery = Promise.all([a.next(), b.next()]);
  await vi.advanceTimersByTimeAsync(1999);
  expect(ping).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  const [left, right] = await recovery;
  expect(left.value).toMatchObject({ state: { status: "ok", turn: 1, failureCount: 0 } });
  expect(right).toEqual(left);
  expect(ping).toHaveBeenCalledTimes(2);
  expect(read).toHaveBeenCalledTimes(2);
  await a.return();
  await b.return();
  expect(vi.getTimerCount()).toBe(0);
});

it("drops superseded updates, never replays to a newcomer and stops even with readers paused at yield", async () => {
  const { live, ping, shutdown } = fixture();
  const a = live();
  expect((await a.next()).value).toMatchObject({ state: { turn: 1 } });
  const b = live();
  const next = b.next();
  await vi.advanceTimersByTimeAsync(4000);
  expect((await next).value).toMatchObject({ state: { turn: 2 } });
  expect((await a.next()).value).toMatchObject({ state: { turn: 3 } });
  expect(ping).toHaveBeenCalledTimes(3);
  shutdown.abort();
  expect(vi.getTimerCount()).toBe(0);
  expect((await b.next()).done).toBe(true);
  expect((await a.next()).done).toBe(true);
  expect((await live().next()).done).toBe(true);
  await vi.advanceTimersByTimeAsync(4000);
  expect(ping).toHaveBeenCalledTimes(3);
});

it("isolates cancellation and releases the last pending read before a new generation", async () => {
  const { live, read, ping } = fixture();
  const started = Promise.withResolvers<AbortSignal>();
  const held = Promise.withResolvers<ReturnType<typeof observed>>();
  read.mockReturnValueOnce(
    Effect.promise((signal) => {
      started.resolve(signal);
      return held.promise;
    })
  );
  const cancel = new AbortController();
  const a = live(cancel.signal);
  const b = live();
  const left = a.next();
  const right = b.next();
  const signal = await started.promise;
  cancel.abort();
  expect((await left).done).toBe(true);
  expect(signal.aborted).toBe(false);
  const closed = b.return();
  const fresh = live();
  const current = fresh.next();
  await closed;
  expect((await right).done).toBe(true);
  expect(signal.aborted).toBe(true);
  held.resolve(observed(999));
  expect((await current).value).toMatchObject({ state: { turn: 1, failureCount: 0 } });
  await vi.advanceTimersByTimeAsync(2000);
  expect((await fresh.next()).value).toMatchObject({ state: { turn: 2 } });
  expect(ping).toHaveBeenCalledTimes(3);
  await fresh.return();
  expect(vi.getTimerCount()).toBe(0);
});

it("interrupts discovery on shutdown without calling autoplayObserve", async () => {
  const { live, ping, read, shutdown } = fixture();
  const started = Promise.withResolvers<AbortSignal>();
  ping.mockReturnValueOnce(
    Effect.promise((signal) => {
      started.resolve(signal);
      return new Promise<never>(() => {});
    })
  );
  const next = live().next();
  const signal = await started.promise;
  shutdown.abort();
  expect((await next).done).toBe(true);
  await vi.advanceTimersByTimeAsync(0);
  expect(signal.aborted).toBe(true);
  expect(read).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
});

it.each(["matched", "wrong-request", "replaced", "observer", "inactive"] as const)(
  "selects only a verified return-to-menu participant without opening a turn panel: %s",
  async (scenario) => {
    const { controller, ping, read, panel } = fixture();
    if (scenario === "inactive")
      ping.mockImplementation(({ requestId }) =>
        Effect.succeed({
          status: "matched",
          requestId,
          target,
          value: { kind: "observed", gameActive: false },
        } as const)
      );
    const check = vi
      .spyOn(controller.game, "returnToMenuObserve")
      .mockImplementation(({ requestId }) =>
        Effect.succeed({
          status: "matched",
          requestId: scenario === "wrong-request" ? "stale" : requestId,
          target: scenario === "replaced" ? { ...target, epoch: 2 } : target,
          value: {
            kind: "observed",
            evidence: {
              playerId: 2,
              observerId: scenario === "observer" ? 1 : 2,
              turn: 41,
              loadingState: "GameStarted",
            },
          },
        } as const)
      );
    const result = await lifecycleParticipant(controller, "menu-request", "returnToMenu");
    expect(result).toEqual(scenario === "matched" ? { target, playerId: 2, turn: 41 } : null);
    expect(check).toHaveBeenCalledTimes(scenario === "inactive" ? 0 : 1);
    expect(panel).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
  }
);
