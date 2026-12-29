// @vitest-environment jsdom

import { act, renderHook, waitFor } from "@testing-library/react";
import { afterAll, afterEach, expect, it, vi } from "vitest";
import "./_setup";

const fetchRpc = vi.hoisted(() => {
  const fetch = vi.fn<(req: Request) => Promise<Response>>();
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => fetch(new Request(url, init)));
  return fetch;
});

import { useSaveDeploy } from "@/app/hooks/useSaveDeploy";
import { useStudioEvents } from "@/app/hooks/useStudioEvents";
import { useStudioOperations } from "@/app/hooks/useStudioOperations";
import {
  getRecipeDefaultCanonicalConfig,
  replaceCanonicalConfig,
} from "@/features/configAuthoring/canonicalConfig";
import { STUDIO_AUTHORING_STATE_KEY } from "@/features/studioState/persistence";
import type { StudioEvent, StudioOperationsCurrent } from "@/lib/orpc";
import { getRecipeArtifacts } from "@/recipes/catalog";
import { useAuthoringStore } from "@/stores/authoringStore";
import { completeStatus, runningStatus } from "../mapConfigSave/fixtures";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  fetchRpc.mockReset();
});
afterAll(() => vi.unstubAllGlobals());

it("renders a declared refusal without adding a daemon row or exposing transport text", async () => {
  fetchRpc.mockImplementationOnce(async (req) =>
    Response.json(
      {
        json: {
          code: "CONFLICT",
          defined: true,
          message: "private refusal text",
          data: {
            beforeWrite: true,
            requestId: (await req.json()).json.requestId,
            safeFailureCategory: "ownership",
            recoveryActions: ["retry-status"],
          },
        },
      },
      { status: 409 }
    )
  );
  const toast = vi.fn();
  const adopt = vi.fn();
  const draft = getRecipeDefaultCanonicalConfig("standard");
  const { result, unmount } = renderHook(() => {
    const ops = useStudioOperations();
    const save = useSaveDeploy({
      ...ops,
      documentGeneration: 1,
      canonicalConfig: draft,
      installCanonicalConfig: vi.fn(),
      adoptSavedBaseline: adopt,
      browserRunning: false,
      toast,
    });
    return { ops, save };
  });
  await act(async () => {
    await result.current.save.handleSaveToCurrent();
  });
  expect(fetchRpc).toHaveBeenCalledOnce();
  expect(new URL(fetchRpc.mock.calls[0]![0].url).pathname).toBe("/rpc/saveDeploy/start");
  expect(result.current.ops.saveDeployOperation).toBeNull();
  expect(result.current.ops.saveDeployRunning).toBe(false);
  expect(adopt).not.toHaveBeenCalled();
  expect(toast).toHaveBeenCalledExactlyOnceWith(
    "Save/Deploy is blocked by another Studio operation.",
    { variant: "error" }
  );
  unmount();
});

it.each(["retained", "restart"])(
  "recovers the original Save through the RPC stream (%s)",
  async (scenario) => {
    let stream!: ReadableStreamDefaultController<Uint8Array>;
    const send = (event: StudioEvent) => {
      stream.enqueue(
        new TextEncoder().encode(
          "event: message\ndata: " + JSON.stringify({ json: event }) + "\n\n"
        )
      );
    };
    const origin = {
      serverInstanceId: "studio",
      serverStartedAt: "2026-12-01T11:00:00Z",
      observedAt: "2026-12-01T11:02:00Z",
    };
    const hello = { type: "hello", ...origin } as const;
    const current: StudioOperationsCurrent = {
      ...origin,
      ok: true,
      runInGame: { active: null, recent: [] },
      saveDeploy: { active: null, recent: [] },
    };
    const starts: string[] = [];
    const lookups: string[] = [];
    const expectedPayloads: unknown[] = [];
    let confirmed = false;
    let reads = 0;
    fetchRpc.mockImplementation(async (req) => {
      switch (new URL(req.url).pathname) {
        case "/rpc/studio/eventsWatch":
          return new Response(
            new ReadableStream<Uint8Array>({
              start(controller) {
                stream = controller;
                send(hello);
              },
            }),
            { headers: { "content-type": "text/event-stream" } }
          );
        case "/rpc/operations/current":
          reads++;
          return Response.json({ json: current });
        case "/rpc/saveDeploy/start":
          starts.push((await req.json()).json.requestId);
          throw new Error("private-wire-sentinel");
        case "/rpc/saveDeploy/status": {
          const input = (await req.json()).json;
          lookups.push(input.requestId);
          expectedPayloads.push(input.expected);
          if (lookups.length === 1) {
            return Response.json(
              { json: { code: "NOT_FOUND", defined: true, message: "No matching submission" } },
              { status: 404 }
            );
          }
          return Response.json({
            json: confirmed
              ? completeStatus(input.requestId)
              : {
                  requestId: input.requestId,
                  ok: false,
                  status: "uncertain",
                  phase: "unknown",
                  safeFailureCategory: "ownership",
                  recoveryActions: ["retry-status"],
                },
          });
        }
        default:
          throw new Error("Unexpected endpoint " + req.url);
      }
    });

    const toast = vi.fn();
    const onRun = vi.fn();
    const initial = getRecipeDefaultCanonicalConfig("standard");
    const alternate = getRecipeArtifacts("standard").catalogConfigs[0];
    if (!alternate) throw new Error("Expected catalog config");
    const draft = replaceCanonicalConfig(initial, alternate.config);
    if (!draft) throw new Error("Expected an editable config");
    useAuthoringStore.getState().installCanonicalConfig(draft);
    useAuthoringStore.getState().setCanonicalConfig(initial);
    const adopt = vi.fn(useAuthoringStore.getState().adoptSavedBaseline);
    const fromStorage = vi.spyOn(Storage.prototype, "getItem");
    const toStorage = vi.spyOn(Storage.prototype, "setItem");
    const { result, unmount } = renderHook(() => {
      const editor = useAuthoringStore();
      const ops = useStudioOperations();
      const save = useSaveDeploy({
        documentGeneration: editor.documentGeneration,
        canonicalConfig: editor.canonicalConfig,
        installCanonicalConfig: editor.installCanonicalConfig,
        adoptSavedBaseline: adopt,
        saveDeployOperation: ops.saveDeployOperation,
        setPendingSaveId: ops.setPendingSaveId,
        saveDeployRunning: ops.saveDeployRunning,
        setSaveDeployOperation: ops.setSaveDeployOperation,
        runInGameRunning: false,
        browserRunning: false,
        toast,
      });
      useStudioEvents({
        setSaveDeployOperation: ops.setSaveDeployOperation,
        setRunInGameOperation: ops.setRunInGameOperation,
        markRunInGameToastHandled: onRun,
        setLocalError: ops.setLocalError,
        clearLocalError: ops.clearLocalErrorIfCurrent,
        reconcileSaveDeploy: save.reconcileSaveDeploy,
      });
      return { ops, save, editor };
    });
    await waitFor(() => expect(reads).toBe(1));
    if (scenario === "restart") vi.useFakeTimers();
    let submitted: Promise<void> | undefined;
    await act(async () => {
      submitted = result.current.save.handleSaveToCurrent();
    });
    if (scenario === "restart") await act(async () => vi.advanceTimersByTimeAsync(0));
    else
      await waitFor(() =>
        expect(toast).toHaveBeenCalledWith(expect.stringContaining("status unknown"), {
          variant: "info",
        })
      );
    const requestId = starts[0];
    if (!requestId) throw new Error("Missing submitted request ID");
    expect(result.current.ops.pendingSaveId).toBe(requestId);
    expect(result.current.ops.saveDeployOperation).toBeNull();
    expect(result.current.ops.saveDeployRunning).toBe(true);
    act(() => result.current.editor.setCanonicalConfig(draft));
    const receipt = completeStatus(requestId);
    if (scenario === "restart") {
      current.serverInstanceId = "replacement";
      // A matching ID in a new daemon's snapshot does not establish ownership.
      current.saveDeploy.recent = [receipt];
      await act(async () => {
        send({ ...hello, serverInstanceId: current.serverInstanceId });
        await vi.advanceTimersByTimeAsync(1);
      });
      expect(result.current.ops.saveDeployOperation).toBeNull();
      expect(adopt).not.toHaveBeenCalled();
      await act(async () => {
        send({ type: "operation", observedAt: origin.observedAt });
        await vi.advanceTimersByTimeAsync(300_001);
        await submitted;
      });
      expect(lookups).toEqual([requestId, requestId]);
      expect(result.current.ops.saveDeployOperation?.status).toBe("uncertain");
      expect(result.current.ops.saveDeployRunning).toBe(false);
      expect(result.current.save.canSaveToCurrent).toBe(false);
      expect(adopt).not.toHaveBeenCalled();
      await act(async () => {
        await result.current.save.handleSaveToCurrent();
        await result.current.save.handleSaveDialogConfirm({ name: "Other" });
        await result.current.save.checkSaveStatus!();
      });
      expect(lookups).toEqual([requestId, requestId, requestId]);
      expect(adopt).not.toHaveBeenCalled();
      confirmed = true;
      await act(async () => result.current.save.checkSaveStatus!());
      expect(lookups).toEqual(Array(4).fill(requestId));
      expect(expectedPayloads).toEqual(
        Array(4).fill({ intent: "current", canonicalConfig: initial })
      );
      expect(result.current.save.checkSaveStatus).toBeUndefined();
      expect(result.current.ops.saveDeployOperation).toEqual(receipt);
      expect(result.current.editor.baselineConfig).toBe(initial.config);
      expect(result.current.editor.canonicalConfig).toBe(draft);
      expect(result.current.editor.canonicalConfig.config).not.toEqual(
        result.current.editor.baselineConfig
      );
      expect(adopt).toHaveBeenCalledOnce();
      expect(starts).toEqual([requestId]);
      unmount();
      return;
    }
    const active = runningStatus("C");
    current.saveDeploy = {
      active,
      recent: [completeStatus("newer"), receipt],
    };
    await act(async () => {
      send(hello);
    });
    await waitFor(() => expect(adopt).toHaveBeenCalledTimes(1));
    await act(async () => {
      await submitted;
      // Buffered invalidations cause a fresh read, not adoption of an old status.
      send({ type: "operation", observedAt: origin.observedAt });
      send({ type: "operation", observedAt: origin.observedAt });
    });
    await waitFor(() => expect(reads).toBe(4));
    expect(result.current.ops.pendingSaveId).toBeNull();
    expect(result.current.ops.saveDeployOperation).toEqual(active);
    expect(result.current.ops.saveDeployRunning).toBe(true);
    expect(result.current.editor.baselineConfig).toBe(initial.config);
    expect(result.current.editor.canonicalConfig).toBe(draft);
    expect(draft.config).not.toEqual(initial.config);
    expect(adopt).toHaveBeenCalledTimes(1);
    expect(starts).toEqual([requestId]);
    expect(reads).toBe(4);
    expect(fromStorage).not.toHaveBeenCalled();
    expect(toStorage).toHaveBeenCalled();
    for (const [index, [key, value]] of toStorage.mock.calls.entries()) {
      expect(toStorage.mock.contexts[index]).toBe(window.localStorage);
      expect(key).toBe(STUDIO_AUTHORING_STATE_KEY);
      expect(value).not.toContain(requestId);
    }
    expect(fetchRpc.mock.calls.map(([req]) => new URL(req.url).pathname)).toEqual([
      "/rpc/studio/eventsWatch",
      "/rpc/operations/current",
      "/rpc/saveDeploy/start",
      "/rpc/operations/current",
      "/rpc/operations/current",
      "/rpc/operations/current",
    ]);
    expect(JSON.stringify(toast.mock.calls)).not.toContain("private-wire-sentinel");
    unmount();
  }
);
