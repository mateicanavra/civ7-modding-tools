import { expect, mock, test } from "bun:test";
import { actor, client, inactive, matched, observed } from "../support/service/recording.js";

const input = {
  requestId: "play-1",
  turns: 1,
  observeAsPlayer: 2,
  returnAsPlayer: 0,
  pause: false,
};

test("settings checks use the selected action's complete input without contacting the game", async () => {
  const unexpected = mock((): never => {
    throw Error("Settings check reached the controller");
  });
  const { checkSettings } = client({
    autoplayObserve: unexpected,
    autoplayConfigure: unexpected,
    autoplayStart: unexpected,
    autoplayStop: unexpected,
  }).autoplay;
  for (const action of ["start", "configure"] as const) {
    for (const turns of [1, 50]) {
      expect(await checkSettings({ action, settings: { ...input, turns } })).toEqual({
        status: "valid",
      });
    }
    for (const settings of [
      null,
      { turns: 1 },
      { ...input, requestId: "" },
      { ...input, turns: 0 },
      { ...input, turns: 1.5 },
      { ...input, turns: 51 },
      { ...input, observeAsPlayer: -1 },
      { ...input, pause: "false" },
      { ...input, permissions: ["autoplay"] },
    ]) {
      expect(await checkSettings({ action, settings })).toEqual({ status: "invalid-settings" });
    }
  }
  const stop = { requestId: "stop", observeAsPlayer: 2, returnAsPlayer: 0 };
  expect(await checkSettings({ action: "stop", settings: stop })).toEqual({ status: "valid" });
  for (const settings of [
    { ...stop, turns: 1 },
    { ...stop, pause: false },
  ]) {
    expect(await checkSettings({ action: "stop", settings })).toEqual({
      status: "invalid-settings",
    });
  }
  const forged = { action: "start" as const, settings: input, actor };
  await expect(checkSettings(forged)).rejects.toMatchObject({ code: "BAD_REQUEST" });
  expect(unexpected).not.toHaveBeenCalled();
});

test("the bound game invocation must allow both read and autoplay before settings are checked", async () => {
  for (const invocation of [
    { ...actor, permissions: ["read"] },
    { ...actor, permissions: ["autoplay"] },
    { ...actor, target: { ...actor.target, realm: "shell" } },
    { ...actor, actor: " " },
  ] satisfies (typeof actor)[]) {
    const { checkSettings } = client({}, invocation).autoplay;
    for (const settings of [input, { turns: 51 }]) {
      expect(await checkSettings({ action: "start", settings })).toEqual({
        status: "permission-denied",
      });
    }
  }
});

test("ordinary binding cannot write; procedure input cannot grant permission", async () => {
  expect(await client({}).autoplay.start(input)).toMatchObject({ reason: "permission-denied" });
  const unexpected = mock((): never => {
    throw Error("Unauthorized start reached the controller");
  });
  const reader = client(
    { autoplayObserve: unexpected, autoplayStart: unexpected },
    { ...actor, permissions: ["read"] }
  );
  expect(await reader.autoplay.start(input)).toMatchObject({ status: "refused" });
  const forged = { ...input, permissions: ["autoplay"] };
  await expect(reader.autoplay.start(forged)).rejects.toMatchObject({ code: "BAD_REQUEST" });
  expect(unexpected).not.toHaveBeenCalled();
});

test("permission to observe another player does not permit a transfer of control", async () => {
  const unexpected = () => {
    throw Error("unauthorized");
  };
  const play = client({
    autoplayObserve: (call) => observed(call, { ...inactive, returnAsPlayer: 2 }),
    autoplayStart: unexpected,
    autoplayConfigure: unexpected,
  });
  const settings = { ...input, returnAsPlayer: 2 };
  expect(await play.autoplay.checkSettings({ action: "start", settings })).toEqual({
    status: "valid",
  });
  expect(await play.autoplay.start(settings)).toMatchObject({
    reason: "wrong-return-player",
  });
  expect(await play.autoplay.configure({ requestId: "config", pause: true })).toMatchObject({
    reason: "wrong-return-player",
  });
  const active = client({
    autoplayObserve: (call) => observed(call, { ...inactive, isActive: true }),
    autoplayStop: unexpected,
  });
  expect(await active.autoplay.stop({ requestId: "stop", returnAsPlayer: 2 })).toMatchObject({
    reason: "wrong-return-player",
  });
});

test.each(["stop", "configure"] as const)(
  "%s cannot redirect active autoplay to the local observer",
  async (action) => {
    const before = { ...inactive, isActive: true, playerId: 2, observeAsPlayer: 2 };
    let writes = 0;
    const unexpected = () => {
      writes++;
      throw new Error("Observer attempted to take control");
    };
    const play = client(
      {
        autoplayObserve: (call) => observed(call, before),
        autoplayStop: unexpected,
        autoplayConfigure: unexpected,
      },
      { ...actor, playerId: 2 }
    );
    expect(await play.autoplay[action]({ requestId: action, returnAsPlayer: 2 })).toMatchObject({
      status: "refused",
      reason: "wrong-return-player",
      dispatch: "not-dispatched",
      before: { playerId: 2, returnAsPlayer: 0 },
    });
    expect(writes).toBe(0);
  }
);

test.each([2, -1])("the controlling player can configure and stop with local ID %d", async (id) => {
  const before = { ...inactive, isActive: true, playerId: id, observeAsPlayer: 2 };
  const configured = { ...before, turns: 1 };
  let state: typeof inactive = before;
  const play = client({
    autoplayObserve: (call) => observed(call, state),
    autoplayConfigure: (call) => {
      expect(call.expected).toEqual(before);
      expect(call.options).toEqual({ turns: 1 });
      state = configured;
      return matched(call, {
        kind: "dispatched" as const,
        before,
        applied: [{ field: "turns" as const, value: 1 }],
      });
    },
    autoplayStop: (call) => {
      expect(call.expected).toEqual(configured);
      expect(call.options).toEqual({ returnAsPlayer: 0 });
      state = { ...configured, isActive: false, playerId: 0 };
      return matched(call, {
        kind: "dispatched" as const,
        before: configured,
        applied: [
          { field: "returnAsPlayer" as const, value: 0 },
          { field: "active" as const, value: false },
        ],
      });
    },
  });
  expect(await play.autoplay.configure({ requestId: "config", turns: 1 })).toMatchObject({
    status: "confirmed",
    after: { isActive: true, playerId: id, returnAsPlayer: 0 },
  });
  expect(await play.autoplay.stop({ requestId: "stop" })).toMatchObject({
    status: "confirmed",
    reason: "control-returned",
    after: { isActive: false, playerId: 0 },
  });
});

test("one-turn activation follows a verified configuration, not a game-turn claim", async () => {
  const events: string[] = [];
  let state = { ...inactive };
  const play = client({
    autoplayObserve: (call) => {
      events.push("read");
      return observed(call, state);
    },
    autoplayStart: (call) => {
      events.push("activate");
      expect(call.options).toEqual({
        turns: 1,
        observeAsPlayer: 2,
        returnAsPlayer: 0,
        pause: false,
      });
      expect(call.expected).toEqual(inactive);
      state = {
        ...state,
        isActive: true,
        turns: 1,
        isPaused: false,
        isPausedOrPending: false,
        observeAsPlayer: 2,
      };
      return matched(call, {
        kind: "dispatched" as const,
        before: inactive,
        preActivation: { ...state, isActive: false },
        applied: [
          { field: "turns" as const, value: 1 },
          { field: "observeAsPlayer" as const, value: 2 },
          { field: "returnAsPlayer" as const, value: 0 },
          { field: "pause" as const, value: false },
          { field: "active" as const, value: true },
        ],
      });
    },
  });
  expect(await play.autoplay.start(input)).toMatchObject({
    status: "confirmed",
    reason: "activated",
    configuration: "changed",
    before: { turn: 41 },
    preActivation: { isActive: false, turns: 1 },
    after: { turn: 41, isActive: true },
  });
  expect(events).toEqual(["read", "activate", "read"]);
});

test("a stale setup proof or a replacement game cannot verify activation", async () => {
  for (const phase of ["unproved", "stale", "replaced", "indeterminate"]) {
    let sends = 0;
    const prepared = {
      ...inactive,
      turns: 1,
      isPaused: false,
      isPausedOrPending: false,
      observeAsPlayer: 2,
    };
    const play = client({
      autoplayObserve: (call) =>
        !sends
          ? observed(call, inactive)
          : observed(
              phase === "replaced" ? { ...call, target: { ...call.target, boot: "later" } } : call,
              { ...prepared, isActive: true }
            ),
      autoplayStart: (call) => {
        sends++;
        if (phase === "indeterminate")
          return matched(call, {
            kind: "indeterminate" as const,
            before: inactive,
            applied: [],
            attempted: { field: "turns" as const, value: 1 },
          });
        return matched(call, {
          kind: "dispatched" as const,
          before: inactive,
          ...(phase !== "unproved" && { preActivation: phase === "stale" ? inactive : prepared }),
          applied: [
            { field: "turns" as const, value: 1 },
            { field: "observeAsPlayer" as const, value: 2 },
            { field: "returnAsPlayer" as const, value: 0 },
            { field: "pause" as const, value: false },
            { field: "active" as const, value: true },
          ],
        });
      },
    });
    expect(await play.autoplay.start(input)).toMatchObject({
      status: "uncertain",
      noRepeat: true,
      dispatch: phase === "indeterminate" ? "indeterminate" : "sent",
    });
    expect(sends).toBe(1);
  }
});

test("a partial setting change is reported and cannot activate", async () => {
  const play = client({
    autoplayObserve: (call) => observed(call, inactive),
    autoplayStart: (call) =>
      matched(call, {
        kind: "partial" as const,
        before: inactive,
        observed: { ...inactive, turns: 1 },
        reason: "changed" as const,
        applied: [{ field: "turns" as const, value: 1 }],
      }),
  });
  expect(await play.autoplay.start(input)).toMatchObject({
    status: "uncertain",
    configuration: "changed",
    after: { turns: 1, isPaused: true },
    noRepeat: true,
  });
});

test("missing activity and omitted unknown limits cannot activate", async () => {
  for (const turns of [-1, 0, 51]) {
    const play = client({
      autoplayObserve: (call) => observed(call, { ...inactive, turns }),
      autoplayStart: () => {
        throw Error("not admitted");
      },
    });
    expect(await play.autoplay.start({ requestId: "play" })).toMatchObject({
      dispatch: "not-dispatched",
    });
  }
});

test("configure alone never activates", async () => {
  let configured = false;
  const play = client({
    autoplayObserve: (call) => observed(call, configured ? { ...inactive, turns: 1 } : inactive),
    autoplayConfigure: (call) => {
      configured = true;
      return matched(call, {
        kind: "dispatched" as const,
        before: inactive,
        applied: [{ field: "turns" as const, value: 1 }],
      });
    },
  });
  expect(await play.autoplay.configure({ requestId: "config", turns: 1 })).toMatchObject({
    status: "confirmed",
    configuration: "changed",
    reason: "configured",
  });
});

test("inactivity alone does not prove that the expected player regained control", async () => {
  for (const player of [-1, 1, 0]) {
    let stopped = false;
    const before = { ...inactive, isActive: true };
    const play = client({
      autoplayObserve: (call) =>
        observed(call, stopped ? { ...inactive, playerId: player } : before),
      autoplayStop: (call) => {
        stopped = true;
        return matched(call, {
          kind: "dispatched" as const,
          before,
          applied: [
            { field: "returnAsPlayer" as const, value: 0 },
            { field: "active" as const, value: false },
          ],
        });
      },
    });
    expect(await play.autoplay.stop({ requestId: "stop", returnAsPlayer: 0 })).toMatchObject({
      status: player === 0 ? "confirmed" : "uncertain",
      noRepeat: player !== 0,
    });
  }
});
