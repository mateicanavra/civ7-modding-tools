// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterAll, afterEach, expect, it, vi } from "vitest";
import { type LiveRuntimeStatusState, observeLiveGame } from "@/features/liveRuntime/model";

const request = vi.hoisted(() => {
  const fetch = vi.fn<(request: Request) => Promise<Response>>();
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => fetch(new Request(url, init)));
  return fetch;
});

import { useReportedSeeds } from "@/app/hooks/useReportedSeeds";
import { useAuthoringStore } from "@/stores/authoringStore";

afterEach(() => {
  request.mockReset();
  vi.restoreAllMocks();
});
afterAll(() => vi.unstubAllGlobals());

const observedTarget = {
  serverInstanceId: "daemon",
  target: { realm: "game", boot: "A", epoch: 1 },
} as const;
const live = { status: "ok", observedTarget, turn: 0 } as const;
const reading = {
  observedTarget,
  observedAt: "2026-12-31T18:00:00.000Z",
  turn: 0,
  mapSeed: 0,
  gameSeed: -42,
};
const clipboard = vi.fn();
function setup() {
  const toast = vi.fn();
  const view = renderHook<
    ReturnType<typeof useReportedSeeds>,
    { watching: boolean; state: LiveRuntimeStatusState }
  >(({ watching, state }) => useReportedSeeds(watching, state, toast), {
    initialProps: { watching: true, state: live },
  });
  return { ...view, toast };
}

it("uses only the current target, reads once and copies the reported pair without refreshing", async () => {
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: clipboard },
  });
  const { result, rerender, unmount } = setup();
  expect(request).not.toHaveBeenCalled();
  request.mockResolvedValueOnce(Response.json({ json: reading }));
  await act(async () => result.current?.onRead());
  expect(request).toHaveBeenCalledOnce();
  const call = request.mock.calls[0]![0];
  expect(new URL(call.url).pathname).toBe("/rpc/control/reportedSeeds");
  expect(await call.clone().json()).toEqual({ json: { observedTarget } });
  const copy = result.current?.pair?.onCopy;
  expect(copy).toBeDefined();
  rerender({ watching: true, state: { ...live, turn: 1 } });
  await result.current?.pair?.onCopy();
  expect(clipboard).toHaveBeenCalledExactlyOnceWith(
    "Civ settings · Turn 0 · 2026-12-31T18:00:00.000Z\nMap seed 0\nGame seed -42"
  );
  rerender({ watching: false, state: live });
  expect(result.current).toBeUndefined();
  await copy?.();
  expect(clipboard).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledOnce();
  unmount();
});

it("never restores a late result after replacement and a return to the original game", async () => {
  const { result, rerender, unmount } = setup();
  let release!: (reply: Response) => void;
  const pending = new Promise<Response>((resolve) => {
    release = resolve;
  });
  request.mockReturnValueOnce(pending);
  act(() => {
    void result.current?.onRead();
    void result.current?.onRead();
  });
  await waitFor(() => expect(request).toHaveBeenCalledOnce());
  const replacement = { ...live, observedTarget: { ...observedTarget, serverInstanceId: "other" } };
  rerender({ watching: true, state: observeLiveGame(observeLiveGame(live, replacement), live) });
  expect(request.mock.calls[0]![0].signal.aborted).toBe(true);
  await act(async () => {
    release(Response.json({ json: reading }));
    await pending;
  });
  expect(result.current?.pair).toBeUndefined();
  expect(result.current?.reading).toBe(false);
  unmount();
});

it.each([
  { gameSeed: undefined },
  { mapSeed: null },
  { gameSeed: 2147483648 },
  { mapSeed: -2147483649 },
  { turn: -1 },
  { observedAt: "bad" },
  { observedTarget: { ...observedTarget, serverInstanceId: "different" } },
  null,
])("replaces the entire prior pair on a failed or mismatched read %j", async (change) => {
  const { result, unmount } = setup();
  request.mockResolvedValueOnce(Response.json({ json: reading }));
  await act(async () => result.current?.onRead());
  expect(result.current?.pair?.gameSeed).toBe(-42);
  request.mockResolvedValueOnce(
    change
      ? Response.json({ json: { ...reading, ...change } })
      : Response.json(
          { json: { defined: false, code: "SERVICE_UNAVAILABLE", message: "private" } },
          { status: 503 }
        )
  );
  await act(async () => result.current?.onRead());
  expect(result.current?.pair).toBeUndefined();
  expect(result.current?.unavailable).toBe(true);
  expect(JSON.stringify(result.current)).not.toContain("private");
  unmount();
});

it("applies both seeds only on an explicit click against the original document and edit", async () => {
  const view = setup();
  const before = useAuthoringStore.getState();
  try {
    request.mockResolvedValueOnce(Response.json({ json: reading }));
    await act(async () => view.result.current?.onRead());
    expect(useAuthoringStore.getState()).toBe(before);
    const adopt = view.result.current?.pair?.onAdopt;
    act(() => adopt?.());
    expect(useAuthoringStore.getState()).toMatchObject({
      seed: "0",
      gameSeed: "-42",
      authoringRevision: before.authoringRevision + 1,
      manualPreviewRevision: before.authoringRevision + 1,
      setupConfig: before.setupConfig,
      worldSettings: before.worldSettings,
    });
    const applied = useAuthoringStore.getState();
    act(() => adopt?.());
    expect(useAuthoringStore.getState()).toBe(applied);
    expect(request).toHaveBeenCalledOnce();
  } finally {
    view.unmount();
    useAuthoringStore.setState(before, true);
  }
});

it.each(["pending edit", "same-id replacement", "new observation"])(
  "keeps the draft when adopting after %s",
  async (reason) => {
    const view = setup();
    const before = useAuthoringStore.getState();
    try {
      let reply!: (r: Response) => void;
      request.mockReturnValueOnce(
        new Promise<Response>((resolve) => {
          reply = resolve;
        })
      );
      act(() => {
        view.result.current?.onRead();
      });
      await waitFor(() => expect(request).toHaveBeenCalledOnce());
      if (reason === "pending edit") useAuthoringStore.getState().editGameSeed("-");
      await act(async () => reply(Response.json({ json: reading })));
      const adopt = view.result.current?.pair?.onAdopt;
      expect(adopt).toBeDefined();
      if (reason === "same-id replacement")
        useAuthoringStore.setState({ documentGeneration: before.documentGeneration + 1 });
      if (reason === "new observation") view.rerender({ watching: false, state: live });
      const edited = useAuthoringStore.getState();
      act(() => adopt?.());
      expect(useAuthoringStore.getState()).toBe(edited);
      expect(request).toHaveBeenCalledOnce();
    } finally {
      view.unmount();
      useAuthoringStore.setState(before, true);
    }
  }
);
