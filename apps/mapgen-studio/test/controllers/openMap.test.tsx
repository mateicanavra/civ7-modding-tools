// @vitest-environment jsdom

import { RecipePanel, TooltipProvider } from "@civ7/mapgen-studio-ui";
import { canonicalValueDigest } from "@civ7/studio-run-workspace";
import { act, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { afterAll, afterEach, expect, it, vi } from "vitest";
import "./_setup";

// Exercise the actual public client. Hold only the HTTP response at the transport boundary.
const fetchRpc = vi.hoisted(() => {
  const fetch = vi.fn<(req: Request) => Promise<Response>>();
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => fetch(new Request(url, init)));
  return fetch;
});

import { useConfigAuthoring } from "@/app/hooks/useConfigAuthoring";
import { useInstallationCheck } from "@/app/hooks/useInstallationCheck";
import { saveStudioAuthoringState } from "@/features/studioState/persistence";
import { getRecipeArtifacts } from "@/recipes/catalog";
import { useAuthoringStore } from "@/stores/authoringStore";

const recipe = getRecipeArtifacts("standard");
const bundled = recipe.catalogConfigs[0]!;
const local = {
  ...recipe.defaultCanonicalConfig,
  name: "River Trial A",
  id: bundled.id,
  description: "Saved locally.",
};
const neighbor = { ...local, id: "aaa", description: "Another copy." };
const response = (configs = [neighbor, local], incomplete = false) =>
  Response.json({ json: { configs, incomplete } });
const initial = useAuthoringStore.getState();
const noop = () => {};

afterEach(() => {
  fetchRpc.mockReset();
  useAuthoringStore.setState(initial);
});
afterAll(() => vi.unstubAllGlobals());

function useEditor() {
  const editor = useAuthoringStore();
  return useConfigAuthoring({ ...editor, toast: noop });
}

function Panel() {
  const { mapPicker, recipeOptions, setPipelineConfig, selectRecipe, openImport, exportConfig } =
    useEditor();
  return (
    <TooltipProvider>
      <RecipePanel
        config={{}}
        configCollapsed
        configSchema={{ type: "object", properties: {} }}
        onConfigChange={setPipelineConfig}
        recipeOptions={recipeOptions}
        recipeId="standard"
        onRecipeChange={selectRecipe}
        mapPicker={mapPicker}
        onSaveToCurrent={noop}
        onSaveAsNew={noop}
        onImportConfig={openImport}
        onExportConfig={exportConfig}
        isDirty={false}
      />
    </TooltipProvider>
  );
}

const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

const issuer = { serverInstanceId: "studio", serverStartedAt: "2026-12-01T11:00:00Z" };
const observedAt = "2026-12-01T11:02:00Z";
const observation = (result: string, daemon = issuer) =>
  Response.json({ json: { ...daemon, observedAt, result } });

it("checks only the saved envelope and leaves edits, Save and the game alone", async () => {
  const { result } = renderHook(useInstallationCheck);
  act(() => result.current.onInstallationContext(issuer));
  expect(result.current.installationCheck).toBeUndefined();
  act(() => initial.installCanonicalConfig(local, local));
  act(() => initial.setCanonicalConfig({ ...local, name: "Edited", config: bundled.config }));
  const before = useAuthoringStore.getState();
  expect(fetchRpc).not.toHaveBeenCalled();
  for (const [outcome, text] of [
    ["matches", "matched the saved catalog"],
    ["differs", "differed from the saved catalog"],
    ["source-changed", "Reopen project maps"],
    ["unavailable", "check unavailable"],
  ] as const) {
    fetchRpc.mockResolvedValueOnce(observation(outcome));
    await act(async () => result.current.installationCheck!.onCheck());
    expect(result.current.installationCheck?.name).toBe(local.name);
    expect(result.current.installationCheck?.message).toContain(text);
    expect(result.current.installationCheck?.message).toContain(
      new Date(observedAt).toLocaleString()
    );
  }
  fetchRpc.mockRejectedValueOnce(new Error("private transport details"));
  await act(async () => result.current.installationCheck!.onCheck());
  expect(result.current.installationCheck?.message).toBe(
    "Installation check unavailable. Try again later."
  );
  expect(useAuthoringStore.getState()).toBe(before);
  expect(fetchRpc).toHaveBeenCalledTimes(5);
  for (const [request] of fetchRpc.mock.calls) {
    expect(new URL(request.url).pathname).toBe("/rpc/saveDeploy/checkInstallation");
    expect((await request.json()).json).toEqual({
      recipe: local.recipe,
      configId: local.id,
      digest: canonicalValueDigest(local),
    });
  }
  act(() => initial.installCanonicalConfig(local));
  expect(result.current.installationCheck).toBeUndefined();
});

it.each(["reopen", "baseline", "write", "reconnect", "instance", "started"])(
  "drops a delayed match after %s, even with an identical map ID and digest",
  async (change) => {
    initial.installCanonicalConfig(local, local);
    const { result } = renderHook(useInstallationCheck);
    expect(result.current.installationCheck).toBeUndefined();
    act(() => result.current.onInstallationContext(issuer));
    let release!: (response: Response) => void;
    fetchRpc.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        release = resolve;
      })
    );
    let done: Promise<void> | undefined;
    await act(async () => {
      done = result.current.installationCheck!.onCheck();
    });
    expect(result.current.installationCheck?.pending).toBe(true);
    const responder = { ...issuer };
    act(() => {
      if (change === "reopen") initial.installCanonicalConfig(local, local);
      if (change === "baseline") initial.adoptSavedBaseline(local);
      if (change === "write") result.current.clearInstallationCheck();
      if (change === "reconnect") {
        result.current.onInstallationContext(null);
        result.current.onInstallationContext(issuer);
      }
      if (change === "instance") responder.serverInstanceId = "other";
      if (change === "started") responder.serverStartedAt = observedAt;
    });
    await act(async () => {
      release(observation("matches", responder));
      await done;
    });
    expect(result.current.installationCheck).toMatchObject({ pending: false, message: undefined });
    expect(fetchRpc).toHaveBeenCalledOnce();
  }
);

it("opens another recipe's project map with its own verified starting copy", async () => {
  const map = {
    ...getRecipeArtifacts("orison-heartlands").defaultCanonicalConfig,
    id: "coastal",
    name: "Coastal",
  };
  fetchRpc.mockResolvedValueOnce(response([{ ...local, id: map.id, name: map.name }, map]));
  render(<Panel />);
  press(`Open map: ${useAuthoringStore.getState().canonicalConfig.name}`);
  press("Open project maps");
  const group = await screen.findByRole("region", { name: "Project maps" });
  expect(within(group).getByRole("button", { name: "Coastal (coastal) · standard" })).toBeTruthy();
  fireEvent.click(
    within(group).getByRole("button", { name: "Coastal (coastal) · orison-heartlands" })
  );
  expect(screen.getByRole("status").textContent).toContain("orison-heartlands");
  press("Replace draft");
  expect(useAuthoringStore.getState()).toMatchObject({
    canonicalConfig: map,
    projectCopy: map,
    startingCopy: { digest: canonicalValueDigest(map), mustExist: true },
  });
});

it("opens only the confirmed source, then the same-ID bundled map without another read", async () => {
  initial.setSeed("419");
  initial.setGameSeed("420");
  const before = useAuthoringStore.getState();
  expect(local.config).not.toEqual(bundled.config);
  fetchRpc.mockResolvedValueOnce(response([neighbor, local], true));
  render(<Panel />);
  press(`Open map: ${before.canonicalConfig.name}`);
  expect(fetchRpc).not.toHaveBeenCalled();
  press("Open project maps");
  const group = await screen.findByRole("region", { name: "Project maps" });
  expect(group.textContent).toContain("Some project maps");
  expect(group.textContent).toContain(local.description);
  expect(within(group).getAllByRole("button")).toHaveLength(2);
  const request = fetchRpc.mock.calls[0]![0];
  expect(new URL(request.url).pathname).toBe("/rpc/authoring/mapConfigs");
  expect((await request.json()).json).toEqual({});
  fireEvent.click(
    within(group).getByRole("button", { name: `${local.name} (${local.id}) · standard` })
  );
  expect(useAuthoringStore.getState()).toBe(before);
  press("Replace draft");
  const picker = screen.getByRole("button", { name: `Open map: ${local.name}` });
  expect(picker.textContent).toBe(local.name);
  expect(picker.title).toBe(`${local.name} (${local.id})`);
  expect(useAuthoringStore.getState()).toMatchObject({
    canonicalConfig: local,
    baselineConfig: local.config,
    startingCopy: { digest: canonicalValueDigest(local), mustExist: true },
    documentGeneration: before.documentGeneration + 1,
    worldSettings: before.worldSettings,
    setupConfig: before.setupConfig,
    seed: "419",
    gameSeed: "420",
  });
  press(`Open map: ${local.name}`);
  const bundles = screen.getByRole("region", { name: "Bundled maps" });
  fireEvent.click(within(bundles).getByRole("button", { name: `${bundled.name} (${bundled.id})` }));
  press("Cancel");
  expect(useAuthoringStore.getState().canonicalConfig).toEqual(local);
  press(`Open map: ${local.name}`);
  press(`${bundled.name} (${bundled.id})`);
  press("Replace draft");
  await act(async () => {
    await useAuthoringStore.persist.rehydrate();
  });
  expect(useAuthoringStore.getState().canonicalConfig).toEqual(bundled);
  expect(useAuthoringStore.getState().startingCopy).toEqual({
    digest: canonicalValueDigest(bundled),
    mustExist: false,
  });
  expect(fetchRpc).toHaveBeenCalledOnce();
});

it("keeps an open editor independent and reloads the last complete same-ID pair", async () => {
  initial.installCanonicalConfig(local, local);
  const first = { ...local, description: "First draft" };
  initial.setCanonicalConfig(first);
  const second = { ...bundled, description: "Second draft" };
  saveStudioAuthoringState({ ...initial, canonicalConfig: second, projectCopy: bundled });
  expect(useAuthoringStore.getState()).toMatchObject({
    canonicalConfig: first,
    startingCopy: { digest: canonicalValueDigest(local), mustExist: true },
  });
  await useAuthoringStore.persist.rehydrate();
  expect(useAuthoringStore.getState()).toMatchObject({
    canonicalConfig: second,
    baselineConfig: bundled.config,
    startingCopy: { digest: canonicalValueDigest(bundled), mustExist: true },
  });
});

it("restores edits against the complete project copy despite a bundled map with the same ID", async () => {
  initial.installCanonicalConfig(local, local);
  const edited = { ...local, description: "Edited before reload", config: bundled.config };
  initial.setCanonicalConfig(edited);
  expect(useAuthoringStore.getState().startingCopy).toEqual({
    digest: canonicalValueDigest(local),
    mustExist: true,
  });
  await useAuthoringStore.persist.rehydrate();
  expect(useAuthoringStore.getState()).toMatchObject({
    canonicalConfig: edited,
    baselineConfig: local.config,
    startingCopy: { digest: canonicalValueDigest(local), mustExist: true },
  });
});

it("refuses ambiguous copies within the same recipe", async () => {
  fetchRpc.mockResolvedValueOnce(response([local, { ...local, name: "Different name" }]));
  render(<Panel />);
  const before = useAuthoringStore.getState();
  press(`Open map: ${before.canonicalConfig.name}`);
  press("Open project maps");
  expect((await screen.findByRole("alert")).textContent).toMatch(/Could not load/);
  expect(useAuthoringStore.getState()).toBe(before);
});

it.each(["empty", "incomplete", "unavailable"])(
  "keeps bundles usable on %s project",
  async (scenario) => {
    if (scenario === "unavailable") fetchRpc.mockRejectedValueOnce(new Error("private path"));
    else fetchRpc.mockResolvedValueOnce(response([], scenario === "incomplete"));
    render(<Panel />);
    press(`Open map: ${initial.canonicalConfig.name}`);
    press("Open project maps");
    const feedback = await screen.findByText(
      scenario === "unavailable"
        ? /Could not load/
        : scenario === "empty"
          ? /No maps found/
          : /Some project maps/
    );
    expect(feedback.getAttribute("role")).toBe(scenario === "unavailable" ? "alert" : "status");
    expect(document.body.textContent).not.toContain("private path");
    if (scenario !== "empty") expect(document.body.textContent).not.toContain("No maps found");
    press(`${bundled.name} (${bundled.id})`);
    press("Replace draft");
    expect(useAuthoringStore.getState().canonicalConfig).toEqual(bundled);
  }
);

it.each(["close", "edit", "same-ID replacement", "reconnect", "newer read"])(
  "drops an outstanding read after %s",
  async (reason) => {
    let release!: (value: Response) => void;
    const held = new Promise<Response>((resolve) => {
      release = resolve;
    });
    fetchRpc.mockReturnValueOnce(held);
    const { result } = renderHook(useEditor);
    act(() => result.current.mapPicker.onOpenChange(true));
    const dialog = result.current.mapPicker.dialog;
    if (dialog?.kind !== "choose") throw new Error("Missing picker");
    let done!: Promise<void>;
    act(() => {
      done = dialog.readProject();
    });
    await vi.waitFor(() => expect(fetchRpc).toHaveBeenCalledOnce());
    act(() => {
      if (reason === "edit") initial.setCanonicalConfig(local);
      if (reason === "same-ID replacement")
        initial.installCanonicalConfig({ ...initial.canonicalConfig, name: "Replacement" });
      if (reason === "reconnect") result.current.invalidateProjectMaps();
      if (reason === "close" || reason === "newer read")
        result.current.mapPicker.onOpenChange(false);
    });
    if (reason === "newer read") {
      fetchRpc.mockResolvedValueOnce(response([neighbor]));
      act(() => result.current.mapPicker.onOpenChange(true));
      const next = result.current.mapPicker.dialog;
      if (next?.kind !== "choose") throw new Error("Expected fresh picker");
      await act(() => next.readProject());
    }
    const before = result.current.mapPicker.dialog;
    const state = useAuthoringStore.getState();
    await act(async () => {
      release(response());
      await done;
    });
    expect(result.current.mapPicker.dialog).toBe(before);
    expect(useAuthoringStore.getState()).toBe(state);
    if (reason === "newer read")
      expect(before).toMatchObject({ project: { maps: [{ id: "aaa" }] } });
    else if (reason === "reconnect") expect(before).toMatchObject({ project: "error" });
    else expect(before).toBeNull();
  }
);

it.each(["edit", "reconnect"])(
  "refuses a stale confirmation after %s before React renders",
  async (reason) => {
    fetchRpc.mockResolvedValueOnce(response([local]));
    const { result } = renderHook(useEditor);
    act(() => result.current.mapPicker.onOpenChange(true));
    const dialog = result.current.mapPicker.dialog;
    if (dialog?.kind !== "choose") throw new Error("Missing picker");
    await act(() => dialog.readProject());
    const loaded = result.current.mapPicker.dialog;
    if (loaded?.kind !== "choose" || typeof loaded.project === "string")
      throw new Error("Expected project maps");
    const choice = loaded.project.maps[0]!;
    act(() => choice.select());
    const confirm = result.current.mapPicker.dialog;
    if (confirm?.kind !== "confirm") throw new Error("Expected confirmation");
    act(() => {
      if (reason === "edit") initial.setSeed("88");
      else result.current.invalidateProjectMaps();
      confirm.confirm();
    });
    expect(useAuthoringStore.getState().canonicalConfig).toBe(initial.canonicalConfig);
    expect(result.current.mapPicker.dialog).toBeNull();
  }
);
