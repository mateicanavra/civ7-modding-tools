// @vitest-environment jsdom

import { act, renderHook } from "@testing-library/react";
import { afterAll, afterEach, expect, it, vi } from "vitest";
import "./_setup";

const request = vi.hoisted(() => {
  const fetch = vi.fn<(request: Request) => Promise<Response>>();
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => fetch(new Request(url, init)));
  return fetch;
});

import { type UseRunInGameArgs, useRunInGame } from "@/app/hooks/useRunInGame";
import { getRecipeDefaultCanonicalConfig } from "@/features/configAuthoring/canonicalConfig";
import { DEFAULT_WORLD_SETTINGS } from "@/ui/constants/defaults";

afterEach(() => request.mockReset());
afterAll(() => vi.unstubAllGlobals());

async function launch() {
  const props = {
    seed: "123",
    gameSeed: "456",
    worldSettings: { ...DEFAULT_WORLD_SETTINGS },
    canonicalConfig: getRecipeDefaultCanonicalConfig("standard"),
    authoringRevision: 2,
    setupConfig: { gameOptions: {}, mapOptions: {}, playerOptions: [{ playerId: 0, options: {} }] },
    setSeed: vi.fn(),
    setGameSeed: vi.fn(),
    setSetupConfig: vi.fn(),
    liveRuntime: { status: "idle" },
    liveRuntimeSuggestions: [],
    runInGameOperation: null,
    setRunInGameOperation: vi.fn(),
    runInGameRunning: false,
    saveDeployRunning: false,
    browserRunning: false,
    runInGameSnapshot: null,
    setRunInGameSnapshot: vi.fn(),
    lastRunInGameToastRef: { current: null },
    setLocalError: vi.fn(),
    toast: vi.fn(),
  } satisfies UseRunInGameArgs;
  const { result } = renderHook(() => useRunInGame(props));
  await act(async () => result.current.handleRunInGame());
  expect(request).toHaveBeenCalledOnce();
  expect(request.mock.calls[0]?.[0].url).toContain("/rpc/runInGame/start");
  return props;
}

it("does not disclose transport details, retry or invent a run when the reply is lost", async () => {
  request.mockRejectedValueOnce(new Error("private-sentinel"));
  const props = await launch();
  const message = "Run in Game status unknown. Check the Game bar before starting another run.";
  expect(props.setLocalError.mock.calls).toEqual([[null], [message]]);
  expect(props.toast.mock.calls).toEqual([[message, { variant: "error" }]]);
  expect(props.setRunInGameSnapshot).not.toHaveBeenCalled();
  expect(props.setRunInGameOperation).not.toHaveBeenCalled();
});

it("distinguishes a declared refusal from a lost reply without rendering server text", async () => {
  request.mockResolvedValueOnce(
    Response.json(
      {
        json: {
          defined: true,
          code: "CONFLICT",
          message: "private-sentinel",
          data: {
            beforeWrite: true,
            namespace: "runInGame",
            safeFailureCategory: "ownership",
            recoveryActions: [],
          },
        },
      },
      { status: 409 }
    )
  );
  const props = await launch();
  expect(props.setLocalError).toHaveBeenLastCalledWith(
    "Run in Game failed: Another operation is in progress."
  );
  expect(props.setRunInGameSnapshot).not.toHaveBeenCalled();
});

it("retains exactly what was sent, paired only with the accepted identity", async () => {
  request.mockResolvedValueOnce(
    Response.json({
      json: {
        status: "running",
        phase: "deploying",
        requestId: "accepted",
        recoveryActions: [],
      },
    })
  );
  const props = await launch();
  const body = await request.mock.calls[0]?.[0].json();
  expect(props.setRunInGameSnapshot).toHaveBeenCalledWith({
    requestId: "accepted",
    authoringRevision: 2,
    launchEnvelope: body.json,
  });
});
