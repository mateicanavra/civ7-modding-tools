// @vitest-environment jsdom

import { act, renderHook } from "@testing-library/react";
import { afterAll, afterEach, expect, it, vi } from "vitest";
import "./_setup";

const request = vi.hoisted(() => {
  const fetch = vi.fn<(request: Request) => Promise<Response>>();
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => fetch(new Request(url, init)));
  return fetch;
});

import { type RunLaunchArgs, useRunInGameLaunch } from "@/app/hooks/useRunInGameLaunch";
import { getRecipeDefaultCanonicalConfig } from "@/features/configAuthoring/canonicalConfig";
import { type RunAttempt, readRunSession } from "@/features/runInGame/session";
import { DEFAULT_WORLD_SETTINGS } from "@/ui/constants/defaults";

const key = "mapgen-studio.run-in-game.v1";
afterEach(() => {
  vi.restoreAllMocks();
  request.mockReset();
  sessionStorage.clear();
});
afterAll(() => vi.unstubAllGlobals());

function editor() {
  return {
    origin: { serverInstanceId: "original", serverStartedAt: "first" },
    seed: "123",
    gameSeed: "-456",
    worldSettings: { ...DEFAULT_WORLD_SETTINGS },
    canonicalConfig: getRecipeDefaultCanonicalConfig("standard"),
    authoringRevision: 2,
    setupConfig: { gameOptions: {}, mapOptions: {}, playerOptions: [{ playerId: 0, options: {} }] },
    setRunInGameOperation: vi.fn(),
    runInGameRunning: false,
    saveDeployRunning: false,
    setRunInGameSnapshot: vi.fn(),
    setLocalError: vi.fn(),
    toast: vi.fn(),
  } satisfies RunLaunchArgs;
}

function mount(props: RunLaunchArgs = editor()) {
  return renderHook(useRunInGameLaunch, { initialProps: props });
}

function running(requestId: string) {
  return {
    status: "running",
    phase: "deploying",
    requestId,
    diagnosticsId: "details",
    recoveryActions: [],
  };
}

async function sent(index: number, action: string): Promise<RunAttempt> {
  const call = request.mock.calls[index]?.[0];
  if (!call) throw new Error("Missing request");
  expect(call.url).toContain("/rpc/runInGame/" + action);
  return (await call.clone().json()).json;
}

async function lostLaunch() {
  request.mockRejectedValueOnce(new Error("private-sentinel"));
  const props = editor();
  const view = mount(props);
  await act(async () => view.result.current.handleRunInGame());
  expect(request).toHaveBeenCalledOnce();
  expect(props.setLocalError).toHaveBeenLastCalledWith(expect.stringContaining("status unknown"));
  expect(JSON.stringify(props.toast.mock.calls)).not.toContain("private-sentinel");
  expect(props.setRunInGameSnapshot).not.toHaveBeenCalled();
  expect(props.setRunInGameOperation).not.toHaveBeenCalled();
  const attempt = await sent(0, "start");
  expect(attempt).toMatchObject({ origin: props.origin, seed: 123, gameSeed: -456 });
  expect(readRunSession()).toEqual(attempt);
  return { view, props, attempt };
}

it("restores only the original request across reload and daemon restart, then checks before exact cancel", async () => {
  const { view, attempt } = await lostLaunch();
  view.unmount();
  const other = {
    ...editor(),
    seed: "789",
    origin: { serverInstanceId: "replacement", serverStartedAt: "later" },
  };
  const { result } = mount(other);
  expect(result.current.runAttempt).toEqual(attempt);
  expect(result.current.runReceipt).toBeUndefined();
  expect(request).toHaveBeenCalledOnce();
  await act(async () => result.current.handleRunInGame());
  await act(async () => result.current.cancelRunInGame());
  expect(request).toHaveBeenCalledOnce();
  request.mockResolvedValueOnce(Response.json({ json: running(attempt.requestId) }));
  await act(async () => result.current.checkRunInGame());
  expect(await sent(1, "status")).toEqual(attempt);
  expect(result.current.runReceipt).toEqual(running(attempt.requestId));
  expect(other.setRunInGameSnapshot).not.toHaveBeenCalled();
  const active = running("another-operation");
  expect(other.setRunInGameOperation.mock.calls[0]?.[0](active)).toBe(active);
  request.mockResolvedValueOnce(
    Response.json({
      json: {
        ...running(attempt.requestId),
        status: "cancelled",
        phase: "cancelled",
        safeFailureCategory: "operation-cancelled",
      },
    })
  );
  await act(async () => result.current.cancelRunInGame());
  expect(await sent(2, "cancel")).toEqual(attempt);
  expect(result.current.runReceipt?.status).toBe("cancelled");
  await act(async () => result.current.cancelRunInGame());
  expect(request).toHaveBeenCalledTimes(3);
  expect(other.setRunInGameSnapshot).not.toHaveBeenCalled();
});

it("recovers an acknowledgement against the submitted revision after further edits", async () => {
  const { view, props, attempt } = await lostLaunch();
  view.rerender({ ...props, seed: "321", gameSeed: "555", authoringRevision: 3 });
  request.mockResolvedValueOnce(Response.json({ json: running(attempt.requestId) }));
  await act(async () => view.result.current.checkRunInGame());
  expect(await sent(1, "status")).toEqual(attempt);
  const { requestId, origin, ...launchEnvelope } = attempt;
  expect(origin).toEqual(props.origin);
  expect(props.setRunInGameSnapshot).toHaveBeenCalledWith({
    requestId,
    authoringRevision: 2,
    launchEnvelope,
  });
});

it.each([
  [404, "NOT_FOUND", "No matching"],
  [410, "GONE", "expired"],
] as const)("keeps %s read-only", async (status, code, copy) => {
  const { view, props, attempt } = await lostLaunch();
  request.mockResolvedValueOnce(
    Response.json({ json: { defined: true, code, message: "private-sentinel" } }, { status })
  );
  await act(async () => view.result.current.checkRunInGame());
  expect(props.setLocalError).toHaveBeenLastCalledWith(expect.stringContaining(copy));
  await act(async () => view.result.current.cancelRunInGame());
  await act(async () => view.result.current.handleRunInGame());
  expect(request).toHaveBeenCalledTimes(2);
  expect(readRunSession()).toEqual(attempt);
  expect(props.setRunInGameOperation).not.toHaveBeenCalled();
});

it.each([true, false])(
  "requires a correlated declared refusal before releasing the slot (matches=%s)",
  async (matches) => {
    request.mockImplementationOnce(async (call) => {
      const { json } = await call.clone().json();
      return Response.json(
        {
          json: {
            defined: true,
            code: "CONFLICT",
            message: "private-sentinel",
            data: {
              requestId: matches ? json.requestId : "different",
              beforeWrite: true,
              safeFailureCategory: "ownership",
              recoveryActions: [],
            },
          },
        },
        { status: 409 }
      );
    });
    const props = editor();
    const { result } = mount(props);
    await act(async () => result.current.handleRunInGame());
    expect(props.setLocalError).toHaveBeenLastCalledWith(
      expect.stringContaining(matches ? "Another operation" : "status unknown")
    );
    expect(readRunSession()).toEqual(matches ? null : await sent(0, "start"));
    expect(props.setRunInGameSnapshot).not.toHaveBeenCalled();
  }
);

it("refuses a mismatched acknowledgement and never promotes it to a cancellation target", async () => {
  request.mockResolvedValueOnce(Response.json({ json: running("other") }));
  const props = editor();
  const { result } = mount(props);
  await act(async () => result.current.handleRunInGame());
  await act(async () => result.current.cancelRunInGame());
  expect(props.setRunInGameSnapshot).not.toHaveBeenCalled();
  expect(request).toHaveBeenCalledOnce();
  expect(readRunSession()).toEqual(await sent(0, "start"));
});

it.each(["invalid", "null", '{"requestId":"forged"}'])(
  "fails closed on malformed session %s",
  async (raw) => {
    sessionStorage.setItem(key, raw);
    const { result } = mount();
    await act(async () => result.current.handleRunInGame());
    await act(async () => result.current.checkRunInGame());
    await act(async () => result.current.cancelRunInGame());
    expect(request).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(key)).toBe(raw);
    expect(result.current.runAttempt).toBe("unavailable");
  }
);

it.each(["read", "quota", "dropped", "disconnected"])(
  "does not dispatch when persistence or identity fails (%s)",
  async (failure) => {
    const deny = () => {
      throw new Error("private-sentinel");
    };
    if (failure === "read") vi.spyOn(Storage.prototype, "getItem").mockImplementation(deny);
    if (failure === "quota") vi.spyOn(Storage.prototype, "setItem").mockImplementation(deny);
    if (failure === "dropped") vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {});
    const props = editor();
    const { result } = mount({
      ...props,
      origin: failure === "disconnected" ? null : props.origin,
    });
    await act(async () => result.current.handleRunInGame());
    expect(request).not.toHaveBeenCalled();
    expect(props.setLocalError).toHaveBeenCalled();
    expect(JSON.stringify(props.toast.mock.calls)).not.toContain("private-sentinel");
  }
);

it("does not adopt a late reply after another submission replaces the session", async () => {
  const { view, props, attempt } = await lostLaunch();
  const replacement = { ...attempt, gameSeed: 42 };
  request.mockImplementationOnce(async () => {
    sessionStorage.setItem(key, JSON.stringify(replacement));
    return Response.json({ json: running(attempt.requestId) });
  });
  await act(async () => view.result.current.checkRunInGame());
  await act(async () => view.result.current.cancelRunInGame());
  expect(readRunSession()).toEqual(replacement);
  expect(request).toHaveBeenCalledTimes(2);
  expect(props.setRunInGameSnapshot).not.toHaveBeenCalled();
  expect(props.setRunInGameOperation).not.toHaveBeenCalled();
});

it("keeps indeterminate dispatch read-only even when the draft changes", async () => {
  const { view, props, attempt } = await lostLaunch();
  request.mockResolvedValueOnce(
    Response.json({
      json: {
        ...running(attempt.requestId),
        status: "uncertain",
        phase: "uncertain",
        safeFailureCategory: "runtime-control",
        recoveryActions: ["retry-status"],
      },
    })
  );
  await act(async () => view.result.current.checkRunInGame());
  view.rerender({ ...props, seed: "111", authoringRevision: 5 });
  await act(async () => view.result.current.handleRunInGame());
  await act(async () => view.result.current.cancelRunInGame());
  expect(view.result.current.runReceipt?.status).toBe("uncertain");
  expect(request).toHaveBeenCalledTimes(2);
  expect(readRunSession()).toEqual(attempt);
});

it("requires fresh status after a lost cancellation and ignores stale callbacks", async () => {
  const { view, attempt } = await lostLaunch();
  request.mockResolvedValueOnce(Response.json({ json: running(attempt.requestId) }));
  await act(async () => view.result.current.checkRunInGame());
  const cancel = view.result.current.cancelRunInGame;
  request.mockRejectedValueOnce(new Error("lost cancel"));
  await act(async () => {
    await cancel();
    await cancel();
  });
  await act(async () => cancel());
  await act(async () => view.result.current.cancelRunInGame());
  expect(request).toHaveBeenCalledTimes(3);
  expect(await sent(2, "cancel")).toEqual(attempt);
  expect(view.result.current.runReceipt).toBeUndefined();
  expect(readRunSession()).toEqual(attempt);
});

it("does not let an earlier render launch after the authenticated connection is lost", async () => {
  const view = mount();
  const launch = view.result.current.handleRunInGame;
  view.rerender({ ...editor(), origin: null });
  await act(async () => launch());
  expect(request).not.toHaveBeenCalled();
  expect(readRunSession()).toBeNull();
});

it("refuses an otherwise complete saved attempt carrying extra authority or nonnumeric seeds", async () => {
  const { view, attempt } = await lostLaunch();
  view.unmount();
  for (const altered of [
    { ...attempt, actor: "other" },
    { ...attempt, seed: "123" },
    { ...attempt, requestId: "not-a-uuid" },
  ]) {
    sessionStorage.setItem(key, JSON.stringify(altered));
    const restored = mount();
    expect(restored.result.current.runAttempt).toBe("unavailable");
    await act(async () => restored.result.current.checkRunInGame());
    await act(async () => restored.result.current.handleRunInGame());
    restored.unmount();
  }
  expect(request).toHaveBeenCalledOnce();
});

it("pairs a successful start with the exact numeric attempt stored before the first fetch", async () => {
  let atDispatch;
  request.mockImplementationOnce(async (call) => {
    atDispatch = readRunSession();
    return Response.json({ json: running((await call.clone().json()).json.requestId) });
  });
  const props = editor();
  const { result } = mount(props);
  await act(async () => result.current.handleRunInGame());
  const attempt = await sent(0, "start");
  expect(atDispatch).toEqual(attempt);
  const { origin, requestId, ...launchEnvelope } = attempt;
  expect(origin).toEqual(props.origin);
  expect(result.current.runReceipt).toEqual(running(requestId));
  expect(props.setRunInGameSnapshot).toHaveBeenCalledWith({
    requestId,
    authoringRevision: props.authoringRevision,
    launchEnvelope,
  });
});

it("drops a start response delivered after the submitting editor unmounts", async () => {
  const props = editor();
  const view = mount(props);
  let respond: (value: Response) => void;
  request.mockReturnValueOnce(
    new Promise<Response>((resolve) => {
      respond = resolve;
    })
  );
  let pending: Promise<void> | undefined;
  await act(async () => {
    pending = view.result.current.handleRunInGame();
  });
  const attempt = await sent(0, "start");
  view.unmount();
  const next = mount();
  await act(async () => {
    respond(Response.json({ json: running(attempt.requestId) }));
    await pending;
  });
  expect(next.result.current.runAttempt).toEqual(attempt);
  expect(next.result.current.runReceipt).toBeUndefined();
  expect(props.setRunInGameSnapshot).not.toHaveBeenCalled();
  expect(props.setRunInGameOperation).not.toHaveBeenCalled();
  expect(request).toHaveBeenCalledOnce();
});
