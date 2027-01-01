// @vitest-environment jsdom

import { canonicalValueDigest } from "@civ7/studio-run-workspace";
import { createORPCErrorFromJson } from "@orpc/client";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "./_setup";

vi.mock("@/features/mapConfigSave/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/mapConfigSave/api")>();
  return { ...actual, saveRepoBackedConfig: vi.fn(actual.saveRepoBackedConfig) };
});
vi.mock("@/lib/orpc", () => ({
  orpcClient: { saveDeploy: { start: vi.fn(), status: vi.fn() } },
}));

import { type UseSaveDeployArgs, useSaveDeploy } from "@/app/hooks/useSaveDeploy";
import { useStudioOperations } from "@/app/hooks/useStudioOperations";
import {
  getRecipeDefaultCanonicalConfig,
  replaceCanonicalConfig,
} from "@/features/configAuthoring/canonicalConfig";
import { saveRepoBackedConfig } from "@/features/mapConfigSave/api";
import type { MapConfigSaveDeployStatus } from "@/features/mapConfigSave/status";
import type { StudioOperationsCurrent } from "@/lib/orpc";
import { orpcClient } from "@/lib/orpc";
import { getRecipeArtifacts } from "@/recipes/catalog";
import { completeStatus, failedStatus, runningStatus } from "../mapConfigSave/fixtures";

const canonicalConfig = getRecipeDefaultCanonicalConfig("standard");
const startingCopy = { digest: canonicalValueDigest(canonicalConfig), mustExist: false };
const origin = { serverInstanceId: "source", serverStartedAt: "2026-06-01T00:00:00Z" };
const submit = vi.mocked(saveRepoBackedConfig);
const saveRpc = vi.mocked(orpcClient.saveDeploy.start);
const statusRpc = vi.mocked(orpcClient.saveDeploy.status);

function makeArgs(over: Partial<UseSaveDeployArgs> = {}): UseSaveDeployArgs {
  return {
    getDocument: vi.fn(() => ({
      documentGeneration: 1,
      projectCopy: "standalone" as const,
      canonicalConfig,
      startingCopy,
    })),
    setSaveDeployOperation: vi.fn(),
    saveDeployOperation: null,
    setPendingSaveId: vi.fn(),
    saveDeployRunning: false,
    browserRunning: false,
    runInGameRunning: false,
    installCanonicalConfig: vi.fn(),
    adoptSavedBaseline: vi.fn(),
    toast: vi.fn(),
    ...over,
  };
}

function currentOperations(
  saveDeploy: StudioOperationsCurrent["saveDeploy"] = { active: null, recent: [] }
): StudioOperationsCurrent {
  return {
    ok: true,
    ...origin,
    observedAt: "2026-06-01T00:00:01Z",
    runInGame: { active: null, recent: [] },
    saveDeploy,
  };
}

function setup(over: Partial<UseSaveDeployArgs> = {}, connected = true) {
  const props = makeArgs(over);
  const view = renderHook((current: UseSaveDeployArgs) => useSaveDeploy(current), {
    initialProps: props,
  });
  if (connected) view.result.current.reconcileSaveDeploy(currentOperations());
  return { ...view, props };
}

beforeEach(() => {
  saveRpc.mockReset();
  statusRpc.mockReset().mockRejectedValue(new Error("unavailable"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  sessionStorage.clear();
});

describe("useSaveDeploy config ownership", () => {
  it("creates a Heartlands map from the edited draft through the same Save action", async () => {
    saveRpc.mockImplementation(async ({ requestId }) => completeStatus(requestId!));
    const { result, props } = setup();
    const map = getRecipeDefaultCanonicalConfig("orison-heartlands");
    const draft = { ...map, config: { ...map.config, sea: 0.6 } };
    vi.mocked(props.getDocument).mockReturnValue({
      documentGeneration: 2,
      projectCopy: "unnamed",
      startingCopy: null,
      canonicalConfig: draft,
    });
    await act(async () => result.current.handleSaveDialogConfirm({ name: "Coastal" }));
    expect(saveRpc).toHaveBeenCalledOnce();
    expect(saveRpc.mock.calls[0]?.[0]).toMatchObject({
      intent: "create",
      canonicalConfig: { recipe: map.recipe, config: draft.config, name: "Coastal" },
    });
  });

  it("rejects foreign settings on both project paths even with a valid map ID", async () => {
    const { result, props } = setup();
    vi.mocked(props.getDocument).mockReturnValue({
      documentGeneration: 2,
      projectCopy: "standalone",
      startingCopy,
      canonicalConfig: {
        ...canonicalConfig,
        recipe: "orison-heartlands",
      },
    });
    await act(async () => result.current.handleSaveToCurrent());
    await act(async () => result.current.handleSaveDialogConfirm({ name: "Other map" }));
    expect(props.toast).toHaveBeenCalledTimes(2);
    expect(submit).not.toHaveBeenCalled();
    expect(saveRpc).not.toHaveBeenCalled();
    expect(props.setPendingSaveId).not.toHaveBeenCalled();
  });

  it("saves the exact current config without a path authority field", async () => {
    saveRpc.mockImplementation(async ({ requestId }) => completeStatus(requestId!));
    const { result } = setup();

    expect(result.current.checkSaveStatus).toBeUndefined();
    await act(async () => result.current.handleSaveToCurrent());

    expect(saveRpc).toHaveBeenCalledTimes(1);
    expect(saveRpc.mock.calls[0]?.[0]).toMatchObject({ intent: "current", startingCopy });
    expect(submit.mock.calls[0]?.[0]).toEqual(expect.objectContaining({ canonicalConfig }));
    expect(submit.mock.calls[0]?.[0].canonicalConfig).toBe(canonicalConfig);
    expect(submit.mock.calls[0]?.[0]).not.toHaveProperty("sourcePath");
  });

  // Save-to-current is baseline-only by contract: the just-saved values become
  // the loaded baseline, but the canonical config is NOT reinstalled — edits made
  // while the save was in flight must survive, and no revision bump may fake a
  // dirty run state. Installing here would silently clobber both.
  it("adopts only the baseline on Save to current — never reinstalls the config", async () => {
    saveRpc.mockImplementation(async ({ requestId }) => completeStatus(requestId!));
    const { result, props } = setup();

    await act(async () => result.current.handleSaveToCurrent());

    expect(props.adoptSavedBaseline).toHaveBeenCalledTimes(1);
    expect(vi.mocked(props.adoptSavedBaseline).mock.calls[0]?.[0]).toBe(canonicalConfig);
    expect(props.installCanonicalConfig).not.toHaveBeenCalled();
  });

  it.each(["cleanup", "dependency-unavailable"] as const)(
    "adopts the confirmed copy once when finalization reports %s",
    async (category) => {
      saveRpc.mockRejectedValue(new Error("reply was lost"));
      const { result, props } = setup();
      const saving = result.current.handleSaveToCurrent();
      await act(async () => {
        await Promise.resolve();
      });
      const [{ requestId }] = submit.mock.calls[0]!;
      const receipt = { ...failedStatus(requestId), deployed: true, safeFailureCategory: category };
      const snapshot = currentOperations({ active: null, recent: [receipt] });
      await act(async () => {
        statusRpc.mockResolvedValueOnce(receipt);
        result.current.reconcileSaveDeploy(snapshot);
        await saving;
      });
      expect(props.adoptSavedBaseline).toHaveBeenCalledTimes(1);
      expect(props.adoptSavedBaseline).toHaveBeenCalledWith(canonicalConfig);
      expect(props.installCanonicalConfig).not.toHaveBeenCalled();
      expect(props.toast).toHaveBeenCalledWith(
        category === "cleanup"
          ? "Config saved and deployed, but cleanup failed."
          : "Config saved and deployed before the service stopped.",
        { variant: "error" }
      );
      expect(saveRpc).toHaveBeenCalledOnce();
    }
  );

  it("does not adopt a baseline when Save to current fails", async () => {
    saveRpc.mockImplementation(async ({ requestId }) => failedStatus(requestId!));
    const { result, props } = setup();

    await act(async () => result.current.handleSaveToCurrent());

    expect(props.adoptSavedBaseline).not.toHaveBeenCalled();
    expect(props.installCanonicalConfig).not.toHaveBeenCalled();
  });

  it("adopts a Save As config only after save and deploy succeeds", async () => {
    saveRpc.mockImplementation(async ({ requestId }) => completeStatus(requestId!));
    const { result, props } = setup();

    await act(async () =>
      result.current.handleSaveDialogConfirm({ name: "New Config", description: "Test save" })
    );

    const saved = vi.mocked(props.installCanonicalConfig).mock.calls[0]?.[0];
    const deployed = submit.mock.calls[0]?.[0]?.canonicalConfig;
    expect(saved).toBeDefined();
    expect(deployed).toBe(saved);
    expect(saveRpc.mock.calls[0]?.[0].intent).toBe("create");
    expect(saveRpc.mock.calls[0]?.[0]).not.toHaveProperty("startingCopy");
    expect(vi.mocked(props.installCanonicalConfig).mock.calls[0]?.[1]).toBe(deployed);
    expect(deployed).toMatchObject({ id: "new-config", name: "New Config" });
    expect(submit.mock.calls[0]?.[0]).not.toHaveProperty("sourcePath");
  });

  it("keeps the dialog open if the new name resolves to the current draft ID", async () => {
    const { result, props } = setup();
    act(() => result.current.handleSaveAsNew());
    await act(async () =>
      result.current.handleSaveDialogConfirm({ name: canonicalConfig.id + "!" })
    );
    expect(result.current.saveDialogState.open).toBe(true);
    expect(saveRpc).not.toHaveBeenCalled();
    expect(props.toast).toHaveBeenCalledWith(expect.stringContaining("different name"), {
      variant: "error",
    });
    expect(props.installCanonicalConfig).not.toHaveBeenCalled();
  });

  it("keeps the draft and name dialog on collision and accepts a different name", async () => {
    saveRpc.mockImplementationOnce(async ({ requestId }) => ({
      ...failedStatus(requestId!),
      saved: false,
      safeFailureCategory: "config-exists",
      recoveryActions: ["edit-config"],
    }));
    const { result, props } = setup();
    act(() => result.current.handleSaveAsNew());
    await act(async () => result.current.handleSaveDialogConfirm({ name: "My Map!" }));
    expect(saveRpc.mock.calls[0]?.[0]).toMatchObject({
      intent: "create",
      canonicalConfig: { id: "my-map" },
    });
    expect(props.toast).toHaveBeenCalledWith(expect.stringContaining("different name"), {
      variant: "error",
    });
    expect(props.installCanonicalConfig).not.toHaveBeenCalled();
    expect(props.adoptSavedBaseline).not.toHaveBeenCalled();
    expect(result.current.saveDialogState.open).toBe(true);
    expect(saveRpc).toHaveBeenCalledOnce();

    saveRpc.mockImplementationOnce(async ({ requestId }) => completeStatus(requestId!));
    await act(async () => result.current.handleSaveDialogConfirm({ name: "My Map 2" }));
    expect(saveRpc.mock.calls[1]?.[0].requestId).not.toBe(saveRpc.mock.calls[0]?.[0].requestId);
    expect(props.installCanonicalConfig).toHaveBeenCalledWith(
      expect.objectContaining({ id: "my-map-2" }),
      expect.objectContaining({ id: "my-map-2" })
    );
    expect(result.current.saveDialogState.open).toBe(false);
  });

  it.each(["complete", "cleanup"] as const)(
    "preserves edits made while Save As is awaiting %s",
    async (outcome) => {
      const response = deferred<MapConfigSaveDeployStatus>();
      saveRpc.mockReturnValue(response.promise);
      const { result, props } = setup();
      let save: Promise<void> | undefined;

      await act(async () => {
        save = result.current.handleSaveDialogConfirm({
          name: "New Config",
          description: "Test save",
        });
        await Promise.resolve();
      });
      const deployed = submit.mock.calls[0]?.[0].canonicalConfig;
      if (!deployed) throw new Error("Expected Save As to submit a canonical config");

      const alternate = getRecipeArtifacts("standard").catalogConfigs[0];
      if (!alternate) throw new Error("Expected a standard recipe catalog config");
      const edited = replaceCanonicalConfig(canonicalConfig, alternate.config);
      if (!edited) throw new Error("Expected the edited canonical config to remain valid");
      vi.mocked(props.getDocument).mockReturnValue({
        documentGeneration: 1,
        projectCopy: "standalone" as const,
        startingCopy,
        canonicalConfig: edited,
      });

      await act(async () => {
        const id = submit.mock.calls[0]![0].requestId;
        response.resolve(
          outcome === "complete"
            ? completeStatus(id)
            : { ...failedStatus(id), deployed: true, safeFailureCategory: "cleanup" as const }
        );
        await save;
      });

      const installed = vi.mocked(props.installCanonicalConfig).mock.calls[0]?.[0];
      expect(installed).toMatchObject({ id: "new-config", name: "New Config" });
      expect(installed?.config).toStrictEqual(edited.config);
      expect(installed?.config).not.toStrictEqual(deployed.config);
      expect(vi.mocked(props.installCanonicalConfig).mock.calls[0]?.[1]).toBe(deployed);
      expect(props.adoptSavedBaseline).not.toHaveBeenCalled();
    }
  );

  it("leaves the visible config unchanged when Save As fails", async () => {
    saveRpc.mockImplementation(async ({ requestId }) => failedStatus(requestId!));
    const { result, props } = setup();

    await act(async () => result.current.handleSaveDialogConfirm({ name: "Failed Copy" }));

    expect(saveRpc).toHaveBeenCalledTimes(1);
    expect(props.installCanonicalConfig).not.toHaveBeenCalled();
    expect(props.adoptSavedBaseline).not.toHaveBeenCalled();
    expect(props.toast).toHaveBeenCalledWith(
      "Config save failed: Deploying the map configuration failed.",
      { variant: "error" }
    );
  });

  it("presents an observed daemon completion over a later failed response", async () => {
    const response = deferred<MapConfigSaveDeployStatus>();
    let operation: MapConfigSaveDeployStatus | null = null;
    const setSaveDeployOperation: UseSaveDeployArgs["setSaveDeployOperation"] = (update) => {
      operation = typeof update === "function" ? update(operation) : update;
    };
    saveRpc.mockReturnValue(response.promise);
    const { result, props } = setup({ setSaveDeployOperation });
    let save: Promise<void> | undefined;

    await act(async () => {
      save = result.current.handleSaveToCurrent();
      await Promise.resolve();
    });
    const requestId = submit.mock.calls[0]?.[0].requestId;
    if (!requestId) throw new Error("Expected Save/Deploy request identity");
    act(() => {
      setSaveDeployOperation(null);
      setSaveDeployOperation(completeStatus(requestId));
      statusRpc.mockResolvedValueOnce(completeStatus(requestId));
      result.current.reconcileSaveDeploy(
        currentOperations({ active: null, recent: [completeStatus(requestId)] })
      );
    });
    await act(async () => {
      await save;
      response.resolve(failedStatus(requestId));
    });

    expect(operation).toEqual(completeStatus(requestId));
    expect(props.toast).toHaveBeenCalledWith("Config saved and deployed.", {
      variant: "success",
    });
    expect(props.toast).not.toHaveBeenCalledWith(expect.stringContaining("failed"), {
      variant: "error",
    });
  });

  it("blocks a second admission while recovery temporarily clears display state", async () => {
    const response = deferred<MapConfigSaveDeployStatus>();
    let operation: MapConfigSaveDeployStatus | null = null;
    const setSaveDeployOperation: UseSaveDeployArgs["setSaveDeployOperation"] = (update) => {
      operation = typeof update === "function" ? update(operation) : update;
    };
    saveRpc.mockReturnValue(response.promise);
    const { result, props } = setup({ setSaveDeployOperation });
    let save: Promise<void> | undefined;

    await act(async () => {
      save = result.current.handleSaveToCurrent();
      await Promise.resolve();
    });
    const requestId = submit.mock.calls[0]?.[0].requestId;
    if (!requestId) throw new Error("Expected Save/Deploy request identity");
    await act(async () => {
      setSaveDeployOperation(null);
      await result.current.handleSaveToCurrent();
    });
    expect(saveRpc).toHaveBeenCalledTimes(1);
    expect(props.toast).toHaveBeenCalledWith(
      "Config save failed: Save/deploy admission is already in progress; finish that operation before saving.",
      { variant: "error" }
    );

    await act(async () => {
      setSaveDeployOperation(completeStatus(requestId));
      statusRpc.mockResolvedValueOnce(completeStatus(requestId));
      result.current.reconcileSaveDeploy(
        currentOperations({ active: null, recent: [completeStatus(requestId)] })
      );
      response.resolve(runningStatus(requestId));
      await save;
    });

    expect(operation).toEqual(completeStatus(requestId));
    expect(props.toast).toHaveBeenCalledWith("Config saved and deployed.", {
      variant: "success",
    });
  });

  it("does not treat a queued response as successful completion", async () => {
    const response = deferred<MapConfigSaveDeployStatus>();
    saveRpc.mockReturnValue(response.promise);
    const { result, props } = setup();
    let save: Promise<void> | undefined;

    await act(async () => {
      save = result.current.handleSaveToCurrent();
      await Promise.resolve();
    });
    const requestId = submit.mock.calls[0]?.[0].requestId;
    if (!requestId) throw new Error("Expected Save/Deploy request identity");
    await act(async () => {
      response.resolve(runningStatus(requestId, "queued"));
      await Promise.resolve();
    });
    expect(props.toast).not.toHaveBeenCalledWith("Config saved and deployed.", {
      variant: "success",
    });

    await act(async () => {
      statusRpc.mockResolvedValueOnce(completeStatus(requestId));
      result.current.reconcileSaveDeploy(
        currentOperations({ active: null, recent: [completeStatus(requestId)] })
      );
      await save;
    });
    expect(props.toast).toHaveBeenCalledWith("Config saved and deployed.", {
      variant: "success",
    });
  });

  it("does not register a terminal waiter after unmount", async () => {
    const response = deferred<MapConfigSaveDeployStatus>();
    saveRpc.mockReturnValue(response.promise);
    const { result, props, unmount } = setup();
    let save: Promise<void> | undefined;

    await act(async () => {
      save = result.current.handleSaveToCurrent();
      await Promise.resolve();
    });
    const requestId = submit.mock.calls[0]?.[0].requestId;
    if (!requestId) throw new Error("Expected Save/Deploy request identity");
    unmount();
    await act(async () => {
      response.resolve(runningStatus(requestId));
      await save;
    });

    expect(props.toast).not.toHaveBeenCalled();
  });

  it.each([
    ["current", "standard"],
    ["as", "standard"],
    ["current", "orison-heartlands"],
    ["as", "orison-heartlands"],
  ] as const)(
    "does not rebase or rename a same-ID replacement after Save %s then opening %s",
    async (mode, recipe) => {
      const response = deferred<MapConfigSaveDeployStatus>();
      saveRpc.mockReturnValue(response.promise);
      const { result, props } = setup();
      const save =
        mode === "as"
          ? result.current.handleSaveDialogConfirm({ name: "Saved copy" })
          : result.current.handleSaveToCurrent();
      vi.mocked(props.getDocument).mockReturnValue({
        documentGeneration: 2,
        projectCopy: "standalone" as const,
        startingCopy,
        canonicalConfig: { ...getRecipeDefaultCanonicalConfig(recipe), id: canonicalConfig.id },
      });
      const [{ requestId }] = submit.mock.calls[0]!;
      await act(async () => {
        response.resolve(completeStatus(requestId));
        await save;
      });
      expect(props.adoptSavedBaseline).not.toHaveBeenCalled();
      expect(props.installCanonicalConfig).not.toHaveBeenCalled();
    }
  );

  it("matches retained A, not active C or the first receipt, after the response is lost", async () => {
    saveRpc.mockRejectedValue(new Error("connection lost"));
    const { result, props } = setup();
    const save = result.current.handleSaveToCurrent();
    await act(async () => {
      await Promise.resolve();
    });
    const [{ requestId }] = submit.mock.calls[0]!;
    expect(requestId).toMatch(/^studio-save-deploy-[0-9a-f-]{36}$/);
    const alternate = getRecipeArtifacts("standard").catalogConfigs[0]!;
    const edited = replaceCanonicalConfig(canonicalConfig, alternate.config)!;
    vi.mocked(props.getDocument).mockReturnValue({
      documentGeneration: 1,
      projectCopy: "standalone" as const,
      startingCopy,
      canonicalConfig: edited,
    });
    const receipt = completeStatus(requestId);
    result.current.reconcileSaveDeploy(
      currentOperations({ active: runningStatus(requestId), recent: [] })
    );
    expect(props.adoptSavedBaseline).not.toHaveBeenCalled();
    const current = currentOperations({
      active: runningStatus("C"),
      recent: [completeStatus("other"), receipt],
    });
    await act(async () => {
      statusRpc.mockResolvedValue(receipt);
      result.current.reconcileSaveDeploy(current);
      result.current.reconcileSaveDeploy(current);
      await save;
    });
    expect(props.adoptSavedBaseline).toHaveBeenCalledTimes(1);
    expect(props.adoptSavedBaseline).toHaveBeenCalledWith(canonicalConfig);
    expect(edited.config).not.toEqual(canonicalConfig.config);
    expect(props.installCanonicalConfig).not.toHaveBeenCalled();
    expect(saveRpc).toHaveBeenCalledTimes(1);
    expect(props.toast).not.toHaveBeenCalledWith(
      expect.stringContaining("failed"),
      expect.anything()
    );
  });

  it("rejects stale start and lookup replies across restarts and settles only the original ID", async () => {
    const start = deferred<MapConfigSaveDeployStatus>();
    const lookup = deferred<MapConfigSaveDeployStatus>();
    saveRpc.mockReturnValue(start.promise);
    statusRpc.mockReturnValueOnce(lookup.promise).mockResolvedValueOnce(completeStatus("wrong"));
    const { result, props } = setup();
    const save = result.current.handleSaveToCurrent();
    const [{ requestId }] = submit.mock.calls[0]!;
    const receipt = completeStatus(requestId);
    const replacement = { ...currentOperations(), serverInstanceId: "second" };
    await act(async () => {
      result.current.reconcileSaveDeploy(replacement);
      result.current.reconcileSaveDeploy(null);
      start.resolve(receipt);
      lookup.resolve(receipt);
      await Promise.resolve();
    });
    expect(props.adoptSavedBaseline).not.toHaveBeenCalled();
    const latest = { ...replacement, serverInstanceId: "third" };
    await act(async () => result.current.reconcileSaveDeploy(latest));
    expect(props.adoptSavedBaseline).not.toHaveBeenCalled();
    expect(props.setSaveDeployOperation).not.toHaveBeenCalled();
    statusRpc.mockResolvedValueOnce(receipt);
    await act(async () => {
      result.current.reconcileSaveDeploy(latest);
      await save;
      result.current.reconcileSaveDeploy(latest);
    });
    expect(statusRpc.mock.calls).toEqual(
      Array(3).fill([
        { requestId, expected: { origin, intent: "current", canonicalConfig, startingCopy } },
      ])
    );
    expect(props.adoptSavedBaseline).toHaveBeenCalledOnce();
    expect(saveRpc).toHaveBeenCalledOnce();
  });

  it("refuses both forms of Save without a verified daemon, including after stream loss", async () => {
    const { result, props } = setup({}, false);
    await act(async () => result.current.handleSaveToCurrent());
    result.current.reconcileSaveDeploy({ ...currentOperations(), serverStartedAt: "" });
    await act(async () => result.current.handleSaveToCurrent());
    result.current.reconcileSaveDeploy(currentOperations());
    result.current.reconcileSaveDeploy(null);
    await act(async () => result.current.handleSaveDialogConfirm({ name: "New copy" }));
    expect(submit).not.toHaveBeenCalled();
    expect(props.toast).toHaveBeenCalledTimes(3);
    expect(props.toast).toHaveBeenCalledWith(expect.stringContaining("daemon"), {
      variant: "info",
    });
  });

  it.each(["missing", "instance", "boot"])("does not invent a result for %s", async (reason) => {
    vi.useFakeTimers();
    saveRpc.mockRejectedValue(new Error("connection lost"));
    const { result, props } = setup();
    const save = result.current.handleSaveToCurrent();
    const [{ requestId }] = submit.mock.calls[0]!;
    const row = completeStatus(requestId);
    result.current.reconcileSaveDeploy({
      ...currentOperations({ active: null, recent: reason === "missing" ? [] : [row] }),
      ...(reason === "instance" ? { serverInstanceId: "replacement" } : {}),
      ...(reason === "boot" ? { serverStartedAt: "2026-06-01T01:00:00Z" } : {}),
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300_000);
      await save;
    });
    expect(saveRpc).toHaveBeenCalledTimes(1);
    expect(props.adoptSavedBaseline).not.toHaveBeenCalled();
    expect(props.toast).toHaveBeenLastCalledWith(expect.stringContaining("status unknown"), {
      variant: "info",
    });
    if (reason === "missing") {
      statusRpc.mockResolvedValueOnce(row);
      await act(async () => result.current.checkSaveStatus!());
      expect(props.adoptSavedBaseline).toHaveBeenCalledTimes(1);
    }
  });

  it.each(["queued", "deploying", "not observed"] as const)(
    "releases only the browser wait at timeout (%s) and applies a late receipt once",
    async (phase) => {
      vi.useFakeTimers();
      const reply = deferred<MapConfigSaveDeployStatus>();
      if (phase === "deploying") saveRpc.mockReturnValue(reply.promise);
      else saveRpc.mockRejectedValue(new Error("lost response"));
      const props = makeArgs();
      const { result } = renderHook(() => {
        const ops = useStudioOperations();
        const save = useSaveDeploy({ ...props, ...ops });
        return { ops, save };
      });
      result.current.save.reconcileSaveDeploy(currentOperations());
      let submitted: Promise<void> | undefined;
      await act(async () => {
        submitted = result.current.save.handleSaveToCurrent();
      });
      const [{ requestId }] = submit.mock.calls[0]!;
      expect(result.current.ops.pendingSaveId).toBe(requestId);
      expect(result.current.ops.saveDeployRunning).toBe(true);
      expect(result.current.ops.saveDeployOperation).toBeNull();
      const row = phase === "not observed" ? null : runningStatus(requestId, phase);
      if (row)
        act(() => {
          result.current.ops.setSaveDeployOperation(row);
          result.current.save.reconcileSaveDeploy(currentOperations({ active: row, recent: [] }));
        });
      if (phase === "deploying") {
        await act(async () => reply.resolve(runningStatus(requestId, "queued")));
        expect(result.current.ops.saveDeployOperation).toBe(row);
      }
      await act(async () => {
        await vi.advanceTimersByTimeAsync(300_000);
        await submitted;
      });
      expect(result.current.ops.pendingSaveId).toBeNull();
      expect(result.current.ops.saveDeployOperation).toBe(row);
      expect(result.current.ops.saveDeployRunning).toBe(row !== null);
      expect(props.adoptSavedBaseline).not.toHaveBeenCalled();

      const receipt = completeStatus(requestId);
      statusRpc.mockResolvedValue(receipt);
      await act(async () => {
        const snapshot = currentOperations({ active: null, recent: [receipt] });
        result.current.save.reconcileSaveDeploy(snapshot);
        result.current.save.reconcileSaveDeploy(snapshot);
      });
      expect(result.current.ops.saveDeployRunning).toBe(false);
      expect(props.adoptSavedBaseline).toHaveBeenCalledTimes(1);
      expect(saveRpc).toHaveBeenCalledTimes(1);
    }
  );

  it.each(["CONFLICT", "BAD_REQUEST", "SERVICE_UNAVAILABLE"] as const)(
    "reports %s without writing a failed row over daemon evidence",
    async (code) => {
      const reply = deferred<MapConfigSaveDeployStatus>();
      saveRpc.mockReturnValue(reply.promise);
      const props = makeArgs();
      const { result } = renderHook(() => {
        const ops = useStudioOperations();
        const save = useSaveDeploy({ ...props, ...ops });
        return { ops, save };
      });
      result.current.save.reconcileSaveDeploy(currentOperations());
      let submitted: Promise<void> | undefined;
      act(() => {
        submitted = result.current.save.handleSaveToCurrent();
      });
      const prior = code === "BAD_REQUEST" ? completeStatus("prior") : runningStatus("C");
      act(() => result.current.ops.setSaveDeployOperation(prior));
      await act(async () => {
        const categories = {
          BAD_REQUEST: "request-validation",
          SERVICE_UNAVAILABLE: "dependency-unavailable",
          CONFLICT: "ownership",
        };
        reply.reject(
          createORPCErrorFromJson({
            code: code,
            defined: true,
            message: "private refusal text",
            data: {
              beforeWrite: true,
              requestId: submit.mock.calls[0]?.[0].requestId,
              recoveryActions: [],
              safeFailureCategory: categories[code],
            },
          })
        );
        await submitted;
      });
      expect(result.current.ops.pendingSaveId).toBeNull();
      expect(result.current.ops.saveDeployOperation).toBe(prior);
      expect(result.current.ops.saveDeployRunning).toBe(prior.status === "running");
      expect(props.toast).toHaveBeenCalledExactlyOnceWith(expect.any(String), { variant: "error" });
      expect(JSON.stringify(vi.mocked(props.toast).mock.calls)).not.toContain("private");
      expect(props.adoptSavedBaseline).not.toHaveBeenCalled();
      expect(saveRpc).toHaveBeenCalledTimes(1);
    }
  );

  it.each(["wrong receipt", "wrong refusal", "internal fault"] as const)(
    "waits for the matching receipt without replay after a %s",
    async (scenario) => {
      if (scenario === "wrong receipt") saveRpc.mockResolvedValue(completeStatus("other"));
      else
        saveRpc.mockRejectedValue(
          scenario === "internal fault"
            ? createORPCErrorFromJson({
                code: "INTERNAL_SERVER_ERROR",
                defined: true,
                message: "private",
                data: {
                  beforeWrite: true,
                  safeFailureCategory: "internal-defect",
                  recoveryActions: ["copy-diagnostics"],
                },
              })
            : createORPCErrorFromJson({
                code: "BAD_REQUEST",
                defined: true,
                message: "private",
                data: {
                  requestId: "other",
                  safeFailureCategory: "request-validation",
                  recoveryActions: [],
                  beforeWrite: true,
                },
              })
        );
      const { result, props } = setup();
      let submitted: Promise<void> | undefined;
      await act(async () => {
        submitted = result.current.handleSaveToCurrent();
      });
      const [{ requestId }] = submit.mock.calls[0]!;
      expect(props.toast).toHaveBeenCalledWith(expect.stringContaining("status unknown"), {
        variant: "info",
      });
      expect(props.setSaveDeployOperation).not.toHaveBeenCalled();
      expect(props.adoptSavedBaseline).not.toHaveBeenCalled();
      await act(async () => {
        statusRpc.mockResolvedValueOnce(completeStatus(requestId));
        result.current.reconcileSaveDeploy(
          currentOperations({ active: null, recent: [completeStatus(requestId)] })
        );
        await submitted;
      });
      expect(props.adoptSavedBaseline).toHaveBeenCalledOnce();
      expect(saveRpc).toHaveBeenCalledOnce();
    }
  );

  it("rejects invalid configs before save or deploy", async () => {
    const { result, props } = setup({
      getDocument: () => ({
        documentGeneration: 1,
        projectCopy: "standalone" as const,
        startingCopy,
        canonicalConfig: { ...canonicalConfig, config: {} },
      }),
    });

    await act(async () => result.current.handleSaveToCurrent());

    expect(saveRpc).not.toHaveBeenCalled();
    expect(props.toast).toHaveBeenCalledWith(
      "Config save failed: Config is invalid for this recipe.",
      { variant: "error" }
    );
  });
});

describe("interrupted submission in this tab", () => {
  async function interrupt(intent: "current" | "create" = "create") {
    let recordedAtDispatch: unknown;
    saveRpc.mockImplementationOnce(async () => {
      recordedAtDispatch = JSON.parse(sessionStorage.getItem(sessionStorage.key(0)!)!);
      throw new Error("lost reply");
    });
    const editor = setup();
    let result: Promise<void> | undefined;
    await act(async () => {
      result =
        intent === "create"
          ? editor.result.current.handleSaveDialogConfirm({ name: "River Trial" })
          : editor.result.current.handleSaveToCurrent();
    });
    const [request] = saveRpc.mock.calls[0]!;
    expect(sessionStorage.length).toBe(1);
    expect(recordedAtDispatch).toEqual(request);
    editor.unmount();
    await result;
    return request;
  }

  describe.each([
    {
      facts: { safeFailureCategory: "save", deployed: false },
      message:
        "Save status unknown. Not deployed. Export your draft before checking the project copy.",
    },
    {
      facts: { safeFailureCategory: "cleanup" },
      message:
        "Save and deployment status unknown. Export your draft. Check the project copy and installed files separately.",
    },
    {
      facts: { safeFailureCategory: "deployment", saved: false },
      message:
        "Config not saved. Deployment status unknown. Check the deployment output and installed files before saving again.",
    },
  ] as const)("incomplete $facts.safeFailureCategory receipt", ({ facts, message }) => {
    const receipt = (requestId: string): MapConfigSaveDeployStatus => ({
      requestId,
      status: "failed",
      phase: "failed",
      ok: false,
      recoveryActions: ["inspect-deploy-output"],
      ...facts,
    });

    it("reports only the unconfirmed checks without adopting the submission", async () => {
      saveRpc.mockImplementationOnce(async ({ requestId }) => receipt(requestId));
      const { result, props } = setup();
      await act(async () => result.current.handleSaveToCurrent());
      expect(props.toast).toHaveBeenCalledExactlyOnceWith(message, { variant: "error" });
      expect(props.installCanonicalConfig).not.toHaveBeenCalled();
      expect(props.adoptSavedBaseline).not.toHaveBeenCalled();
      expect(saveRpc).toHaveBeenCalledOnce();
    });

    it("shows the same guidance after reload without changing the draft or replaying Save", async () => {
      const { requestId, ...expected } = await interrupt("current");
      statusRpc.mockResolvedValueOnce(receipt(requestId));
      const { result, props } = setup({}, false);
      await act(async () => result.current.reconcileSaveDeploy(currentOperations()));
      expect(statusRpc).toHaveBeenCalledExactlyOnceWith({ requestId, expected });
      expect(result.current.saveReview).toMatchObject({ requestId, message });
      expect(result.current.checkSaveStatus).toBeUndefined();
      expect(props.installCanonicalConfig).not.toHaveBeenCalled();
      expect(props.adoptSavedBaseline).not.toHaveBeenCalled();
      expect(saveRpc).toHaveBeenCalledOnce();
    });
  });

  it.each(["current", "create"] as const)(
    "reviews the exact %s receipt after two reloads without adopting it",
    async (intent) => {
      const { requestId, ...expected } = await interrupt(intent);
      const next = getRecipeArtifacts("standard").catalogConfigs[0]!;
      const reader = { ...currentOperations(), serverInstanceId: "replacement" };
      const toast = vi.fn();
      for (let i = 0; i < 2; i++) {
        const { result, props, unmount } = setup(
          {
            getDocument: () => ({
              documentGeneration: 1,
              projectCopy: "standalone" as const,
              canonicalConfig: next,
              startingCopy,
            }),
            toast,
          },
          false
        );
        expect(statusRpc).toHaveBeenCalledTimes(i);
        expect(result.current.saveReview?.requestId).toBe(requestId);
        expect(result.current.saveReview?.target).toEqual(
          expect.objectContaining({
            id: expected.canonicalConfig.id,
            name: expected.canonicalConfig.name,
          })
        );
        statusRpc.mockResolvedValueOnce(completeStatus(requestId));
        const another = runningStatus("another-writer");
        await act(async () => {
          result.current.reconcileSaveDeploy({
            ...reader,
            saveDeploy: { active: another, recent: [completeStatus(requestId)] },
          });
        });
        expect(statusRpc).toHaveBeenLastCalledWith({ requestId, expected });
        expect(result.current.saveReview?.message).toMatch(/saved and deployed/i);
        expect(result.current.checkSaveStatus).toBeUndefined();
        await act(async () => result.current.reconcileSaveDeploy(currentOperations()));
        expect(statusRpc).toHaveBeenCalledTimes(i + 1);
        expect(result.current.saveReview?.message).toMatch(/saved and deployed/i);
        expect(props.setSaveDeployOperation).not.toHaveBeenCalled();
        expect(props.installCanonicalConfig).not.toHaveBeenCalled();
        expect(props.adoptSavedBaseline).not.toHaveBeenCalled();
        await act(async () => {
          await result.current.handleSaveToCurrent();
          await result.current.handleSaveDialogConfirm({ name: "Other" });
        });
        expect(saveRpc).toHaveBeenCalledOnce();
        unmount();
      }
      expect(toast).not.toHaveBeenCalledWith(expect.any(String), { variant: "success" });
    }
  );

  it("keeps Save As only through a refused write and reload, ignoring an abandoned lookup", async () => {
    const first = await interrupt();
    const late = deferred<MapConfigSaveDeployStatus>();
    statusRpc.mockReturnValueOnce(late.promise);
    const editor = setup();
    expect(editor.result.current.checkSaveStatus).toBeDefined();
    act(() => editor.result.current.saveReview!.onKeepDraft());
    expect(editor.result.current.saveAsOnly).toBe(true);
    saveRpc.mockImplementationOnce(async ({ requestId }) => {
      throw createORPCErrorFromJson({
        code: "CONFLICT",
        defined: true,
        message: "refused",
        data: {
          requestId,
          beforeWrite: true,
          safeFailureCategory: "ownership",
          recoveryActions: [],
        },
      });
    });
    await act(async () => {
      await editor.result.current.handleSaveDialogConfirm({ name: "Refused" });
      late.resolve(completeStatus(first.requestId));
    });
    expect(editor.result.current.saveReview).toBeUndefined();
    expect(editor.result.current.saveAsOnly).toBe(true);
    expect(editor.props.installCanonicalConfig).not.toHaveBeenCalled();
    editor.unmount();
    const { result } = setup();
    expect(result.current.saveAsOnly).toBe(true);
    await act(async () => result.current.handleSaveToCurrent());
    expect(saveRpc).toHaveBeenCalledTimes(2);
    saveRpc.mockImplementationOnce(async ({ requestId }) => completeStatus(requestId));
    await act(async () => result.current.handleSaveDialogConfirm({ name: "Another copy" }));
    expect(result.current.saveAsOnly).toBe(false);
    expect(sessionStorage.length).toBe(0);
  });

  it("keeps a replacement draft Save As-only when an earlier document finishes saving", async () => {
    await interrupt();
    let documentGeneration = 1;
    const { result, props, unmount } = setup({
      getDocument: () => ({
        documentGeneration,
        projectCopy: "standalone" as const,
        canonicalConfig,
        startingCopy,
      }),
    });
    act(() => result.current.saveReview!.onKeepDraft());
    const reply = deferred<MapConfigSaveDeployStatus>();
    saveRpc.mockReturnValueOnce(reply.promise);
    let pending: Promise<void> | undefined;
    await act(async () => {
      pending = result.current.handleSaveDialogConfirm({ name: "New copy" });
    });
    documentGeneration++;
    await act(async () => {
      reply.resolve(completeStatus(saveRpc.mock.calls[1]![0].requestId));
      await pending;
    });
    expect(props.installCanonicalConfig).not.toHaveBeenCalled();
    expect(result.current.saveAsOnly).toBe(true);
    unmount();
    expect(setup().result.current.saveAsOnly).toBe(true);
  });

  it("keeps an interrupted Save available when selecting a new recipe", async () => {
    const first = await interrupt();
    const { result, props } = setup({}, false);
    act(() => result.current.openConfig(canonicalConfig, "unnamed"));
    expect(props.installCanonicalConfig).toHaveBeenCalledWith(canonicalConfig, "unnamed");
    expect(result.current.saveReview?.requestId).toBe(first.requestId);
    expect(result.current.checkSaveStatus).toBeDefined();
    expect(saveRpc).toHaveBeenCalledOnce();
  });

  it("does not use the latest receipt as proof, or overwrite a new submission on a late response", async () => {
    const first = await interrupt();
    const late = deferred<MapConfigSaveDeployStatus>();
    statusRpc.mockRejectedValueOnce(new Error("not found")).mockReturnValueOnce(late.promise);
    const { result, props } = setup({}, false);
    await act(async () =>
      result.current.reconcileSaveDeploy({
        ...currentOperations(),
        saveDeploy: { active: null, recent: [completeStatus(first.requestId)] },
      })
    );
    expect(result.current.saveReview?.message).toMatch(/unknown/i);
    let lookup: Promise<void> | undefined;
    act(() => {
      lookup = result.current.checkSaveStatus!();
    });
    act(() => result.current.openConfig(canonicalConfig, canonicalConfig));
    expect(props.installCanonicalConfig).toHaveBeenCalledWith(canonicalConfig, canonicalConfig);
    expect(result.current.saveReview).toBeUndefined();
    expect(result.current.saveAsOnly).toBe(false);
    saveRpc.mockRejectedValueOnce(new Error("second reply lost"));
    await act(async () => {
      void result.current.handleSaveToCurrent();
      late.resolve(completeStatus(first.requestId));
      await lookup;
    });
    expect(saveRpc).toHaveBeenCalledTimes(2);
    expect(JSON.parse(sessionStorage.getItem(sessionStorage.key(0)!)!)).toEqual(
      saveRpc.mock.calls[1]![0]
    );
    expect(props.adoptSavedBaseline).not.toHaveBeenCalled();
  });

  it("does not clear a tab record it cannot read, even on explicit Open", async () => {
    const first = await interrupt();
    const key = sessionStorage.key(0)!;
    const blocked = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    const { result, props } = setup();
    act(() => result.current.openConfig(canonicalConfig, canonicalConfig));
    expect(props.installCanonicalConfig).not.toHaveBeenCalled();
    expect(result.current.saveReview?.message).toMatch(/unavailable/i);
    blocked.mockRestore();
    act(() => result.current.saveReview!.onKeepDraft());
    expect(JSON.parse(sessionStorage.getItem(key)!)).toEqual(first);
  });

  it("does not start if the tab cannot record the request", async () => {
    const { result, props } = setup();
    saveRpc.mockImplementationOnce(async ({ requestId }) => completeStatus(requestId));
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    await act(async () => result.current.handleSaveToCurrent());
    expect(saveRpc).not.toHaveBeenCalled();
    expect(props.toast).toHaveBeenCalledWith(expect.stringContaining("No Save was sent"), {
      variant: "error",
    });
  });

  it("keeps a malformed entry blocked, including when the choice cannot be recorded", async () => {
    const first = await interrupt();
    const key = sessionStorage.key(0)!;
    sessionStorage.setItem(key, JSON.stringify({ ...first, origin: null }));
    const { result } = setup();
    expect(result.current.saveReview?.message).toMatch(/unavailable/i);
    expect(statusRpc).not.toHaveBeenCalled();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    act(() => result.current.saveReview!.onKeepDraft());
    expect(result.current.saveReview).toBeDefined();
    await act(async () => result.current.handleSaveToCurrent());
    expect(saveRpc).toHaveBeenCalledOnce();
  });
});

function deferred<T>() {
  let rejectPromise = (_cause: unknown): void => {
    throw new Error("Missing reject");
  };
  let resolvePromise = (_value: T): void => {
    throw new Error("Deferred promise resolver was not initialized");
  };
  const promise = new Promise<T>((resolve, reject) => {
    rejectPromise = reject;
    resolvePromise = resolve;
  });
  return { promise, resolve: resolvePromise, reject: rejectPromise };
}
