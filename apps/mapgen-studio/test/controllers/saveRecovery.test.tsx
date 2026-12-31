// @vitest-environment jsdom

import { canonicalValueDigest } from "@civ7/studio-run-workspace";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterAll, afterEach, expect, it, vi } from "vitest";
import "./_setup";

const fetchRpc = vi.hoisted(() => {
  const fetch = vi.fn<(req: Request) => Promise<Response>>();
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => fetch(new Request(url, init)));
  return fetch;
});

import { useMapPicker } from "@/app/hooks/useMapPicker";
import { useSaveDeploy } from "@/app/hooks/useSaveDeploy";
import { useStudioEvents } from "@/app/hooks/useStudioEvents";
import { useStudioOperations } from "@/app/hooks/useStudioOperations";
import {
  getRecipeDefaultCanonicalConfig,
  replaceCanonicalConfig,
} from "@/features/configAuthoring/canonicalConfig";
import type { MapConfigSaveDeployStatus } from "@/features/mapConfigSave/status";
import { STUDIO_AUTHORING_STATE_KEY } from "@/features/studioState/persistence";
import type { StudioEvent, StudioOperationsCurrent } from "@/lib/orpc";
import { getRecipeArtifacts } from "@/recipes/catalog";
import { useAuthoringStore } from "@/stores/authoringStore";
import { completeStatus, runningStatus } from "../mapConfigSave/fixtures";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  sessionStorage.clear();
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
            recoveryActions: [],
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
      getDocument: () => ({
        documentGeneration: 1,
        projectCopy: "standalone",
        canonicalConfig: draft,
        startingCopy: { digest: canonicalValueDigest(draft), mustExist: false },
      }),
      installCanonicalConfig: vi.fn(),
      adoptSavedBaseline: adopt,
      browserRunning: false,
      toast,
    });
    return { ops, save };
  });
  result.current.save.reconcileSaveDeploy({
    serverInstanceId: "studio",
    serverStartedAt: "2026-12-01T11:00:00Z",
    observedAt: "2026-12-01T11:02:00Z",
    ok: true,
    runInGame: { active: null, recent: [] },
    saveDeploy: { active: null, recent: [] },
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
    "Studio could not confirm exclusive access to this installation.",
    { variant: "error" }
  );
  unmount();
});

it.each(["retained", "restart", "same reader", "opened copy"])(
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
    const startOrigins: unknown[] = [];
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
        case "/rpc/authoring/mapConfigs":
          return Response.json({
            json: { configs: [{ ...draft, name: "Project copy" }], incomplete: false },
          });
        case "/rpc/saveDeploy/start": {
          const start = (await req.json()).json;
          starts.push(start.requestId);
          startOrigins.push(start.origin);
          throw new Error("private-wire-sentinel");
        }
        case "/rpc/saveDeploy/status": {
          const input = (await req.json()).json;
          lookups.push(input.requestId);
          expectedPayloads.push(input.expected);
          if (scenario !== "retained" && lookups.length === 1) {
            return Response.json(
              { json: { code: "NOT_FOUND", defined: true, message: "No matching submission" } },
              { status: 404 }
            );
          }
          return Response.json({
            json:
              confirmed || scenario === "retained"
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
    const startingCopy = { digest: canonicalValueDigest(draft), mustExist: true };
    useAuthoringStore.getState().installCanonicalConfig(draft, draft);
    useAuthoringStore.getState().setCanonicalConfig(initial);
    const adopt = vi.fn(useAuthoringStore.getState().adoptSavedBaseline);
    const fromStorage = vi.spyOn(Storage.prototype, "getItem");
    const toStorage = vi.spyOn(Storage.prototype, "setItem");
    const { result, unmount } = renderHook(() => {
      const editor = useAuthoringStore();
      const ops = useStudioOperations();
      const { mapPicker, invalidateProjectMaps } = useMapPicker(
        editor.canonicalConfig,
        [],
        editor.installCanonicalConfig
      );
      const save = useSaveDeploy({
        getDocument: useAuthoringStore.getState,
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
        enabled: true,
        invalidateProjectMaps,
        setSaveDeployOperation: ops.setSaveDeployOperation,
        setRunInGameOperation: ops.setRunInGameOperation,
        markRunInGameToastHandled: onRun,
        setLocalError: ops.setLocalError,
        clearLocalError: ops.clearLocalErrorIfCurrent,
        reconcileSaveDeploy: save.reconcileSaveDeploy,
      });
      return { ops, save, editor, mapPicker };
    });
    await waitFor(() => expect(reads).toBe(1));
    if (scenario !== "retained") vi.useFakeTimers();
    let submitted: Promise<void> | undefined;
    await act(async () => {
      submitted = result.current.save.handleSaveToCurrent();
    });
    if (scenario !== "retained") await act(async () => vi.advanceTimersByTimeAsync(0));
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
    const issuer = {
      serverInstanceId: origin.serverInstanceId,
      serverStartedAt: origin.serverStartedAt,
    };
    const receipt = completeStatus(requestId);
    if (scenario !== "retained") {
      if (scenario === "restart") current.serverInstanceId = "replacement";
      // A snapshot identifies its reader, even if the retained row has another issuer.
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
      expect(result.current.save.checkSaveStatus).toBeDefined();
      expect(adopt).not.toHaveBeenCalled();
      if (scenario === "opened copy") {
        act(() => result.current.mapPicker.onOpenChange(true));
        const choose = result.current.mapPicker.dialog;
        if (choose?.kind !== "choose") throw new Error("Expected a map picker");
        await act(async () => {
          await choose.readProject();
        });
        const loaded = result.current.mapPicker.dialog;
        if (loaded?.kind !== "choose" || typeof loaded.project === "string")
          throw new Error("Expected project maps");
        const copy = loaded.project.maps[0]!;
        act(() => copy.select());
        const confirm = result.current.mapPicker.dialog;
        if (confirm?.kind !== "confirm") throw new Error("Expected confirmation");
        act(() => confirm.confirm());
        expect(result.current.editor.canonicalConfig.name).toBe("Project copy");
        expect(result.current.save.checkSaveStatus).toBeDefined();
      }
      await act(async () => {
        await result.current.save.handleSaveToCurrent();
        await result.current.save.handleSaveDialogConfirm({ name: "Other" });
        await result.current.save.checkSaveStatus!();
      });
      expect(lookups).toEqual([requestId, requestId, requestId]);
      expect(adopt).not.toHaveBeenCalled();
      expect(startOrigins).toEqual([issuer]);
      confirmed = true;
      await act(async () => result.current.save.checkSaveStatus!());
      expect(lookups).toEqual(Array(4).fill(requestId));
      expect(expectedPayloads).toEqual(
        Array(4).fill({ origin: issuer, intent: "current", canonicalConfig: initial, startingCopy })
      );
      expect(result.current.save.checkSaveStatus).toBeUndefined();
      expect(result.current.ops.saveDeployOperation).toEqual(receipt);
      if (scenario === "opened copy") {
        expect(result.current.editor.canonicalConfig).toEqual({ ...draft, name: "Project copy" });
        expect(result.current.editor.startingCopy).toEqual({
          digest: canonicalValueDigest({ ...draft, name: "Project copy" }),
          mustExist: true,
        });
        expect(result.current.editor.baselineConfig).toEqual(draft.config);
        expect(adopt).not.toHaveBeenCalled();
        expect(starts).toEqual([requestId]);
        unmount();
        return;
      }
      expect(result.current.editor.baselineConfig).toBe(initial.config);
      expect(result.current.editor.startingCopy).toEqual({
        digest: canonicalValueDigest(initial),
        mustExist: true,
      });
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
    expect(startOrigins).toEqual([issuer]);
    expect(lookups).toEqual([requestId]);
    expect(expectedPayloads).toEqual([
      { origin: issuer, intent: "current", canonicalConfig: initial, startingCopy },
    ]);
    expect(fromStorage.mock.contexts).not.toContain(window.localStorage);
    expect(toStorage.mock.contexts).toContain(window.localStorage);
    expect(toStorage.mock.contexts).toContain(window.sessionStorage);
    for (const [index, [key, value]] of toStorage.mock.calls.entries()) {
      if (toStorage.mock.contexts[index] === window.sessionStorage) {
        expect(JSON.parse(value)).toEqual({
          requestId,
          origin: issuer,
          intent: "current",
          canonicalConfig: initial,
          startingCopy,
        });
        continue;
      }
      expect(toStorage.mock.contexts[index]).toBe(window.localStorage);
      expect(key).toBe(STUDIO_AUTHORING_STATE_KEY);
      expect(value).not.toContain(requestId);
      expect(value).not.toContain("startingCopy");
    }
    expect(fetchRpc.mock.calls.map(([req]) => new URL(req.url).pathname)).toEqual([
      "/rpc/studio/eventsWatch",
      "/rpc/operations/current",
      "/rpc/saveDeploy/start",
      "/rpc/operations/current",
      "/rpc/saveDeploy/status",
      "/rpc/operations/current",
      "/rpc/operations/current",
    ]);
    expect(JSON.stringify(toast.mock.calls)).not.toContain("private-wire-sentinel");
    unmount();
    await useAuthoringStore.persist.rehydrate();
    expect(useAuthoringStore.getState()).toMatchObject({
      canonicalConfig: draft,
      baselineConfig: initial.config,
      startingCopy: { digest: canonicalValueDigest(initial), mustExist: true },
    });
  }
);

function renderSaveEditor() {
  const current: StudioOperationsCurrent = {
    serverInstanceId: "studio",
    serverStartedAt: "2026-12-01T11:00:00Z",
    observedAt: "2026-12-01T11:02:00Z",
    ok: true,
    runInGame: { active: null, recent: [] },
    saveDeploy: { active: null, recent: [] },
  };
  const toast = vi.fn();
  const { result } = renderHook(() => {
    const editor = useAuthoringStore();
    const ops = useStudioOperations();
    const save = useSaveDeploy({
      ...ops,
      getDocument: useAuthoringStore.getState,
      installCanonicalConfig: editor.installCanonicalConfig,
      adoptSavedBaseline: editor.adoptSavedBaseline,
      browserRunning: false,
      toast,
    });
    return { save, ops, editor };
  });
  result.current.save.reconcileSaveDeploy(current);
  return { result, current, toast };
}

it.each(["River Trial", "Studio Current"])(
  "names a new recipe draft before its first Save, including an explicit %s",
  async (name) => {
    const initial = useAuthoringStore.getInitialState();
    expect(initial.startingCopy).toBeNull();
    initial.installCanonicalConfig(initial.canonicalConfig, "unnamed");
    const edited = replaceCanonicalConfig(
      initial.canonicalConfig,
      getRecipeArtifacts("standard").catalogConfigs[0]!.config
    )!;
    initial.setCanonicalConfig(edited);
    await useAuthoringStore.persist.rehydrate();
    const { result } = renderSaveEditor();
    expect(result.current.editor.projectCopy).toBe("unnamed");
    expect(result.current.editor.startingCopy).toBeNull();
    act(() => result.current.save.handleSaveAsNew());
    expect(result.current.save.saveDialogState).toEqual({ open: true, name: "", description: "" });
    act(() => result.current.save.closeSaveDialog());
    expect(fetchRpc).not.toHaveBeenCalled();
    fetchRpc.mockImplementation(async (req) => {
      const { json } = await req.clone().json();
      return Response.json({ json: completeStatus(json.requestId) });
    });
    act(() => result.current.save.handleSaveAsNew());
    await act(() => result.current.save.handleSaveDialogConfirm({ name }));
    const created = (await fetchRpc.mock.calls[0]![0].json()).json;
    expect(created.intent).toBe("create");
    expect(created).not.toHaveProperty("startingCopy");
    expect(created.canonicalConfig.name).toBe(name);
    expect(created.canonicalConfig.config).toEqual(edited.config);
    expect(result.current.editor.projectCopy).toEqual(created.canonicalConfig);
    await act(() => result.current.save.handleSaveToCurrent());
    const saved = (await fetchRpc.mock.calls[1]![0].json()).json;
    expect(saved.intent).toBe("current");
    expect(saved.canonicalConfig).toEqual(created.canonicalConfig);
    expect(saved.startingCopy).toEqual({
      digest: canonicalValueDigest(created.canonicalConfig),
      mustExist: true,
    });
    expect(fetchRpc).toHaveBeenCalledTimes(2);
  }
);

it.each([false, true])(
  "compares Current after reload with the opened project (edited %s)",
  async (edit) => {
    const opened = getRecipeArtifacts("standard").catalogConfigs.find(
      (map) => map.id === "swooper-earthlike"
    )!;
    const draft = edit
      ? replaceCanonicalConfig(opened, getRecipeDefaultCanonicalConfig("standard").config)!
      : opened;
    if (edit) expect(draft.config).not.toEqual(opened.config);
    useAuthoringStore.getState().installCanonicalConfig(opened, opened);
    if (edit) useAuthoringStore.getState().setCanonicalConfig(draft);
    await useAuthoringStore.persist.rehydrate();
    const { result } = renderSaveEditor();
    fetchRpc.mockImplementationOnce(async (req) =>
      Response.json({ json: completeStatus((await req.clone().json()).json.requestId) })
    );
    await act(async () => result.current.save.handleSaveToCurrent());
    expect(fetchRpc).toHaveBeenCalledOnce();
    const request = fetchRpc.mock.calls[0]![0];
    expect(new URL(request.url).pathname).toBe("/rpc/saveDeploy/start");
    const { canonicalConfig, startingCopy, intent } = (await request.json()).json;
    expect(intent).toBe("current");
    expect(canonicalConfig).toEqual(draft);
    expect(startingCopy).toEqual({ digest: canonicalValueDigest(opened), mustExist: true });
  }
);

it.each(["v5", "missing", "another map", "invalid config", "invalid metadata", "unknown recipe"])(
  "keeps edits and Save As but refuses Current with %s opening evidence",
  async (problem) => {
    const opened = getRecipeDefaultCanonicalConfig("standard");
    const draft = { ...opened, description: "My edits" };
    const editor = useAuthoringStore.getState();
    editor.installCanonicalConfig(opened, opened);
    editor.setCanonicalConfig(draft);
    const snapshot = JSON.parse(window.localStorage.getItem(STUDIO_AUTHORING_STATE_KEY)!);
    const storage = window.localStorage;
    if (problem === "v5") {
      delete snapshot.projectCopy;
      snapshot.schemaVersion = 5;
      storage.removeItem(STUDIO_AUTHORING_STATE_KEY);
      storage.setItem("mapgen-studio.authoring-state.v5", JSON.stringify(snapshot));
    } else {
      if (problem === "missing") delete snapshot.projectCopy;
      if (problem === "another map") snapshot.projectCopy.id = "another-map";
      if (problem === "invalid config") snapshot.projectCopy.config = {};
      if (problem === "invalid metadata") snapshot.projectCopy.name = null;
      if (problem === "unknown recipe") snapshot.projectCopy.recipe = "unknown";
      storage.setItem(STUDIO_AUTHORING_STATE_KEY, JSON.stringify(snapshot));
    }
    await useAuthoringStore.persist.rehydrate();
    expect(useAuthoringStore.getState().canonicalConfig).toEqual(draft);
    const edited = { ...draft, description: "Further edits" };
    editor.setCanonicalConfig(edited);
    await useAuthoringStore.persist.rehydrate();
    const { result, toast } = renderSaveEditor();
    await act(async () => result.current.save.handleSaveToCurrent());
    expect(fetchRpc).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(expect.stringContaining("Save & Deploy As"), {
      variant: "error",
    });
    expect(result.current.editor.canonicalConfig).toEqual(edited);
    expect(result.current.editor.startingCopy).toBeNull();
    fetchRpc.mockImplementationOnce(async (req) =>
      Response.json({ json: completeStatus((await req.clone().json()).json.requestId) })
    );
    await act(async () => result.current.save.handleSaveDialogConfirm({ name: "New copy" }));
    expect(fetchRpc).toHaveBeenCalledOnce();
    const created = (await fetchRpc.mock.calls[0]![0].json()).json;
    expect(created.intent).toBe("create");
    expect(created).not.toHaveProperty("startingCopy");
    expect(created.canonicalConfig.config).toEqual(edited.config);
    expect(result.current.editor.startingCopy).toEqual({
      digest: canonicalValueDigest(created.canonicalConfig),
      mustExist: true,
    });
  }
);

it("keeps a stale draft editable and lets the author save a new copy after a conflict", async () => {
  const opened = getRecipeDefaultCanonicalConfig("standard");
  const edited = { ...opened, description: "My edits" };
  useAuthoringStore.getState().installCanonicalConfig(opened, opened);
  useAuthoringStore.getState().setCanonicalConfig(edited);
  const { result, current, toast } = renderSaveEditor();
  fetchRpc.mockImplementationOnce(async (req) =>
    Response.json({ json: runningStatus((await req.clone().json()).json.requestId, "queued") })
  );
  let saving: Promise<void> | undefined;
  await act(async () => {
    saving = result.current.save.handleSaveToCurrent();
  });
  const { requestId, ...expected } = (await fetchRpc.mock.calls[0]![0].json()).json;
  expect(expected.canonicalConfig).toEqual(edited);
  expect(expected.startingCopy).toEqual({ digest: canonicalValueDigest(opened), mustExist: true });
  const conflict: MapConfigSaveDeployStatus = {
    requestId,
    ok: false,
    phase: "failed",
    status: "failed",
    safeFailureCategory: "source-conflict",
    saved: false,
    deployed: false,
    recoveryActions: ["edit-config"],
  };
  fetchRpc.mockResolvedValueOnce(Response.json({ json: conflict }));
  await act(async () => {
    result.current.save.reconcileSaveDeploy({
      ...current,
      saveDeploy: { active: null, recent: [conflict] },
    });
    await saving;
  });
  expect(fetchRpc).toHaveBeenCalledTimes(2);
  expect((await fetchRpc.mock.calls[1]![0].json()).json).toEqual({ requestId, expected });
  expect(result.current.ops.saveDeployOperation).toEqual(conflict);
  expect(result.current.ops.saveDeployRunning).toBe(false);
  expect(result.current.save.checkSaveStatus).toBeUndefined();
  expect(result.current.editor.canonicalConfig).toBe(edited);
  expect(result.current.editor.baselineConfig).toBe(opened.config);
  expect(result.current.editor.startingCopy).toEqual(expected.startingCopy);
  expect(toast).toHaveBeenCalledExactlyOnceWith(
    "The project map changed or is missing. Your edits are still here. Use Save & Deploy As or reopen the project map.",
    { variant: "error" }
  );

  fetchRpc.mockImplementationOnce(async (req) =>
    Response.json({ json: completeStatus((await req.clone().json()).json.requestId) })
  );
  await act(async () => result.current.save.handleSaveDialogConfirm({ name: "New copy" }));
  const created = (await fetchRpc.mock.calls[2]![0].json()).json;
  expect(created.intent).toBe("create");
  expect(created.requestId).not.toBe(requestId);
  expect(created).not.toHaveProperty("startingCopy");
  expect(result.current.editor.startingCopy).toEqual({
    digest: canonicalValueDigest(created.canonicalConfig),
    mustExist: true,
  });
});

it.each(["edit", "import", "edit before deployment failure"])(
  "protects a same-ID %s when Save As settles before the next render",
  async (change) => {
    const submitted = getRecipeDefaultCanonicalConfig("standard");
    const next = replaceCanonicalConfig(
      submitted,
      getRecipeArtifacts("standard").catalogConfigs[0]!.config
    )!;
    expect(next.config).not.toEqual(submitted.config);
    useAuthoringStore.getState().installCanonicalConfig(submitted);
    const { result, current, toast } = renderSaveEditor();
    fetchRpc.mockRejectedValueOnce(new Error("lost reply"));
    let saving: Promise<void> | undefined;
    await act(async () => {
      saving = result.current.save.handleSaveDialogConfirm({ name: "River Trial" });
    });
    await waitFor(() => expect(fetchRpc).toHaveBeenCalledOnce());
    const requestId = result.current.ops.pendingSaveId;
    if (!requestId) throw new Error("Missing pending Save");
    const active = runningStatus("other");
    const start = (await fetchRpc.mock.calls[0]![0].json()).json;
    expect(start.intent).toBe("create");
    expect(start).not.toHaveProperty("startingCopy");
    expect(start.canonicalConfig.config).toEqual(submitted.config);
    const { requestId: sentId, ...expected } = start;
    expect(sentId).toBe(requestId);
    const receipt: MapConfigSaveDeployStatus =
      change === "edit before deployment failure"
        ? {
            requestId,
            ok: false,
            status: "failed",
            phase: "failed",
            safeFailureCategory: "deployment",
            saved: false,
            recoveryActions: ["inspect-deploy-output"],
          }
        : completeStatus(requestId);
    fetchRpc.mockResolvedValueOnce(Response.json({ json: receipt }));
    await act(async () => {
      if (change === "import") result.current.editor.installCanonicalConfig(next);
      else result.current.editor.setCanonicalConfig(next);
      result.current.ops.setSaveDeployOperation(active);
      result.current.save.reconcileSaveDeploy({
        ...current,
        saveDeploy: { active, recent: [receipt] },
      });
      await saving;
    });
    expect(result.current.ops.saveDeployOperation).toEqual(active);
    expect(result.current.ops.pendingSaveId).toBeNull();
    const { canonicalConfig, baselineConfig } = result.current.editor;
    if (receipt.status === "failed") {
      expect(canonicalConfig).toBe(next);
      expect(baselineConfig).toBe(submitted.config);
      expect(result.current.editor.startingCopy).toEqual({
        digest: canonicalValueDigest(submitted),
        mustExist: false,
      });
      expect(toast).toHaveBeenLastCalledWith(
        "Config not saved. Deployment status unknown. Check the deployment output and installed files before saving again.",
        { variant: "error" }
      );
      expect(toast).not.toHaveBeenCalledWith(expect.any(String), { variant: "success" });
    } else {
      expect(canonicalConfig.id).toBe(change === "import" ? next.id : "river-trial");
      expect(result.current.editor.startingCopy).toEqual({
        digest: canonicalValueDigest(change === "import" ? next : start.canonicalConfig),
        mustExist: change !== "import",
      });
    }
    expect(baselineConfig).toEqual(change === "import" ? next.config : submitted.config);
    expect(canonicalConfig.config).toEqual(next.config);
    expect(fetchRpc).toHaveBeenCalledTimes(2);
    const lookup = fetchRpc.mock.calls[1]![0];
    expect(new URL(lookup.url).pathname).toBe("/rpc/saveDeploy/status");
    expect((await lookup.json()).json).toEqual({ requestId, expected });
    if (change === "edit") {
      await act(async () => {
        await useAuthoringStore.persist.rehydrate();
      });
      expect(result.current.editor).toMatchObject({
        canonicalConfig,
        baselineConfig: submitted.config,
        startingCopy: { digest: canonicalValueDigest(start.canonicalConfig), mustExist: true },
      });
    }
  }
);
