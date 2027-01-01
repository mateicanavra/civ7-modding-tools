// @vitest-environment jsdom

import type { MapConfigEnvelope } from "@civ7/mapgen-config";
import { canonicalValueDigest } from "@civ7/studio-run-workspace";
import { act, renderHook } from "@testing-library/react";
import type { ChangeEvent } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "./_setup";
import { type UseConfigAuthoringArgs, useConfigAuthoring } from "@/app/hooks/useConfigAuthoring";
import {
  admitCanonicalConfig,
  getRecipeDefaultCanonicalConfig,
} from "@/features/configAuthoring/canonicalConfig";
import {
  parseMapConfigFile,
  serializeMapConfigFile,
} from "@/features/configAuthoring/importExport";
import { getRecipeArtifacts } from "@/recipes/catalog";
import { useAuthoringStore } from "@/stores/authoringStore";

const defaultConfig = getRecipeDefaultCanonicalConfig("standard");

it("round-trips complete Heartlands presets and rejects missing fields, pins and extra inputs", () => {
  const { result, args } = setup();
  act(() => result.current.selectRecipe("orison-heartlands"));
  expect(args.installCanonicalConfig).not.toHaveBeenCalled();
  const confirmation = result.current.mapPicker.dialog;
  if (confirmation?.kind !== "confirm") throw new Error("Expected recipe confirmation");
  act(() => confirmation.confirm());
  const map = getRecipeDefaultCanonicalConfig("orison-heartlands");
  expect(args.installCanonicalConfig).toHaveBeenCalledWith(map, "unnamed");
  expect(map.latitudeBounds).toEqual({ topLatitude: 74, bottomLatitude: -74 });
  expect(map.config).toEqual({
    sea: 0.38,
    compression: 1.12,
    tropicalVapor: 1.18,
    recovery: 1,
    anchor: "auto",
  });
  const edited = { ...map, config: { ...map.config, sea: 0.6, anchor: { referenceSea: 0.38 } } };
  expect(parseMapConfigFile(serializeMapConfigFile(edited).json)).toEqual({
    ok: true,
    value: edited,
  });
  for (const config of [
    {},
    ...Object.keys(map.config).map((key) =>
      Object.fromEntries(Object.entries(map.config).filter(([name]) => name !== key))
    ),
    { ...map.config, extra: true },
    { ...map.config, anchor: { model: "orison-drift-1", candidate: 3 } },
    { ...map.config, anchor: { referenceSea: 7 } },
    { ...map.config, anchor: { referenceSea: 0, candidate: 3 } },
    { ...map.config, sea: 2 },
    defaultConfig.config,
  ]) {
    expect(admitCanonicalConfig({ ...map, config })).toBeUndefined();
    expect(parseMapConfigFile(JSON.stringify({ ...map, config })).ok).toBe(false);
  }
  expect(admitCanonicalConfig({ ...map, recipe: "standard" })).toBeUndefined();
  expect(admitCanonicalConfig({ ...map, recipe: "unknown" })).toBeUndefined();
});

function setup(canonicalConfig: MapConfigEnvelope = defaultConfig) {
  const args: UseConfigAuthoringArgs = {
    canonicalConfig,
    setCanonicalConfig: vi.fn(),
    installCanonicalConfig: vi.fn(),
    toast: vi.fn(),
  };
  const view = renderHook((current: UseConfigAuthoringArgs) => useConfigAuthoring(current), {
    initialProps: args,
  });
  return { ...view, args };
}

function importEvent(text: string | Promise<string> | null): ChangeEvent<HTMLInputElement> {
  return {
    target: {
      files: text === null ? [] : [{ text: async () => text }],
      value: "selected.config.json",
    },
  } as unknown as ChangeEvent<HTMLInputElement>;
}

function heldFile() {
  let resolve!: (text: string) => void;
  let reject!: (error: Error) => void;
  const event = importEvent(
    new Promise<string>((yes, no) => {
      resolve = yes;
      reject = no;
    })
  );
  return { event, resolve, reject };
}

describe("import into the live draft", () => {
  const initial = useAuthoringStore.getState();
  const a = JSON.stringify({ ...defaultConfig, name: "Earlier file" });
  const b = { ...defaultConfig, name: "Later file" };

  afterEach(() => {
    useAuthoringStore.setState(initial, true);
  });

  function editor() {
    const toast = vi.fn();
    const hook = renderHook(() => useConfigAuthoring({ ...useAuthoringStore(), toast }));
    return { ...hook, toast };
  }

  it.each(["edit", "seed", "same-ID project", "Save As"])(
    "keeps a newer %s and its Save target before the next render",
    async (change) => {
      const { result, toast } = editor();
      const file = heldFile();
      const done = result.current.importFile(file.event);
      await act(async () => {
        if (change === "edit") {
          result.current.setPipelineConfig(
            getRecipeArtifacts("standard").catalogConfigs[0]!.config
          );
        } else if (change === "seed") {
          initial.setSeed("5030");
        } else if (change === "same-ID project") {
          initial.installCanonicalConfig(initial.canonicalConfig, initial.canonicalConfig);
        } else {
          const saved = { ...defaultConfig, id: "copy", name: "Copy" };
          const edited = getRecipeArtifacts("standard").catalogConfigs[0]!;
          initial.installCanonicalConfig({ ...saved, config: edited.config }, saved);
        }
        const changed = useAuthoringStore.getState();
        expect(changed).not.toBe(initial);
        file.resolve(a);
        await done;
        expect(useAuthoringStore.getState()).toBe(changed);
      });
      expect(toast).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("draft"), {
        variant: "info",
      });
    }
  );

  it.each(["pending", "valid", "invalid", "unreadable"])(
    "discards an older file even when a newer selection is %s",
    async (state) => {
      const { result, toast } = editor();
      const first = heldFile();
      const second = heldFile();
      const older = result.current.importFile(first.event);
      const newer = result.current.importFile(second.event);
      await act(async () => {
        if (state === "unreadable") second.reject(new Error("private details"));
        if (state === "invalid") second.resolve("{");
        if (state === "valid") second.resolve(JSON.stringify(b));
        if (state !== "pending") await newer;
        const before = useAuthoringStore.getState();
        const messages = toast.mock.calls.length;
        first.resolve(a);
        await older;
        expect(useAuthoringStore.getState()).toBe(before);
        expect(toast).toHaveBeenCalledTimes(messages);
        if (state === "pending") {
          second.resolve(JSON.stringify(b));
          await newer;
        }
      });
      expect(useAuthoringStore.getState().canonicalConfig).toEqual(
        state === "valid" || state === "pending" ? b : initial.canonicalConfig
      );
    }
  );

  it("reports only the current read failure and allows retry after clearing the input", async () => {
    const { result, toast } = editor();
    const file = heldFile();
    const older = result.current.importFile(file.event);
    expect(file.event.target.value).toBe("");
    const latest = result.current.importFile(
      importEvent(Promise.reject(new Error("private path")))
    );
    await latest;
    file.reject(new Error("superseded"));
    await older;
    expect(useAuthoringStore.getState()).toBe(initial);
    expect(toast).toHaveBeenCalledExactlyOnceWith(
      "Could not read the config file. Check that it is accessible and try again.",
      { variant: "error" }
    );
    await act(() => result.current.importFile(importEvent(JSON.stringify(b))));
    expect(useAuthoringStore.getState().canonicalConfig).toEqual(b);
  });

  it("keeps an exported recipe draft unnamed on import and reload without losing edits", async () => {
    const edited = {
      ...defaultConfig,
      config: getRecipeArtifacts("standard").catalogConfigs[0]!.config,
    };
    expect(edited.config).not.toEqual(defaultConfig.config);
    const file = serializeMapConfigFile(edited);
    initial.installCanonicalConfig(defaultConfig, defaultConfig);
    const { result } = editor();
    await act(() => result.current.importFile(importEvent(file.json)));
    const expected = { canonicalConfig: edited, projectCopy: "unnamed", startingCopy: null };
    expect(useAuthoringStore.getState()).toMatchObject(expected);
    await act(async () => {
      await useAuthoringStore.persist.rehydrate();
    });
    expect(useAuthoringStore.getState()).toMatchObject(expected);
  });

  it("exports only the working map and reopens it as a standalone draft across reload", async () => {
    initial.installCanonicalConfig(defaultConfig, defaultConfig);
    initial.setCanonicalConfig(b);
    const file = serializeMapConfigFile(useAuthoringStore.getState().canonicalConfig);
    expect(JSON.parse(file.json)).toEqual(b);
    const { result } = editor();
    await act(() => result.current.importFile(importEvent(file.json)));
    await act(async () => {
      await useAuthoringStore.persist.rehydrate();
    });
    expect(useAuthoringStore.getState()).toMatchObject({
      canonicalConfig: b,
      startingCopy: { digest: canonicalValueDigest(b), mustExist: false },
    });
  });

  it("ignores cancellation and installs the selected file once with its own baseline", async () => {
    initial.setSeed("5029");
    initial.setGameSeed("5030");
    initial.installCanonicalConfig(defaultConfig, defaultConfig);
    const before = useAuthoringStore.getState();
    const { result, toast } = editor();
    const file = heldFile();
    const done = result.current.importFile(file.event);
    await result.current.importFile(importEvent(null));
    expect(useAuthoringStore.getState()).toBe(before);
    await act(async () => {
      file.resolve(JSON.stringify(b));
      await done;
    });
    const after = useAuthoringStore.getState();
    expect(after).toMatchObject({
      canonicalConfig: b,
      baselineConfig: b.config,
      startingCopy: { digest: canonicalValueDigest(b), mustExist: false },
      documentGeneration: before.documentGeneration + 1,
      authoringRevision: before.authoringRevision + 1,
      seed: "5029",
      gameSeed: "5030",
    });
    expect(after.setupConfig).toBe(before.setupConfig);
    expect(after.worldSettings).toBe(before.worldSettings);
    expect(Object.isFrozen(after.canonicalConfig)).toBe(true);
    expect(toast).toHaveBeenCalledExactlyOnceWith("Config imported", { variant: "success" });
  });

  it.each(["resolve", "reject"])("drops a read after unmount (%s)", async (outcome) => {
    const { result, unmount, toast } = editor();
    const file = heldFile();
    const done = result.current.importFile(file.event);
    unmount();
    if (outcome === "resolve") file.resolve(a);
    else file.reject(new Error("private details"));
    await done;
    expect(useAuthoringStore.getState()).toBe(initial);
    expect(toast).not.toHaveBeenCalled();
  });
});

function selectBundled(result: ReturnType<typeof setup>["result"], id: string) {
  act(() => result.current.mapPicker.onOpenChange(true));
  const list = result.current.mapPicker.dialog;
  if (list?.kind !== "choose") throw new Error("Missing bundled maps");
  act(() => list.bundled.find((map) => map.id === id)!.select());
  const confirmation = result.current.mapPicker.dialog;
  if (confirmation?.kind !== "confirm") throw new Error("Missing replacement confirmation");
  act(() => confirmation.confirm());
}

describe("useConfigAuthoring", () => {
  it("reports unsupported saved values without installing defaults, and allows explicit catalog recovery", () => {
    const current = getRecipeArtifacts("standard").catalogConfigs[0];
    if (current === undefined) throw new Error("Standard catalog fixture is missing");
    const retired = {
      ...current,
      config: { ...current.config, hydrography: { water: { model: "legacy-sink-mask" } } },
    };
    const { result, args, rerender } = setup(retired);
    expect(args.toast).toHaveBeenCalledWith(expect.stringContaining("no longer supported"), {
      variant: "error",
    });
    expect(args.installCanonicalConfig).not.toHaveBeenCalled();
    expect(result.current.pipelineConfig).toBe(retired.config);
    expect(result.current.configIsAdmitted).toBe(false);
    rerender(args);
    expect(args.toast).toHaveBeenCalledTimes(1);
    act(() => result.current.setPipelineConfig(current.config));
    expect(args.setCanonicalConfig).not.toHaveBeenCalled();

    selectBundled(result, current.id);
    expect(args.installCanonicalConfig).toHaveBeenCalledWith(current);
    expect(args.setCanonicalConfig).not.toHaveBeenCalled();
  });

  it("installs exact frozen catalog and recipe configs atomically", () => {
    const artifacts = getRecipeArtifacts("standard");
    const catalogConfig = artifacts.catalogConfigs.find((config) => config.id !== defaultConfig.id);
    if (catalogConfig === undefined) throw new Error("Standard catalog fixture is missing");
    const { result, args } = setup();

    selectBundled(result, catalogConfig.id);
    expect(args.installCanonicalConfig).toHaveBeenLastCalledWith(catalogConfig);

    act(() => result.current.selectRecipe("standard"));
    expect(args.installCanonicalConfig).toHaveBeenLastCalledWith(
      artifacts.defaultCanonicalConfig,
      "unnamed"
    );
    // Whole-envelope installs must not travel the working-edit path — that
    // would leave the baseline stale and every freshly-loaded config dirty.
    expect(args.setCanonicalConfig).not.toHaveBeenCalled();
    expect(Object.isFrozen(artifacts.defaultCanonicalConfig)).toBe(true);
    expect(artifacts.defaultCanonicalConfig).not.toHaveProperty("source");
    expect(artifacts.defaultCanonicalConfig).not.toHaveProperty("preset");
  });

  it("edits only config payload while preserving envelope identity and catalog authority", () => {
    const artifacts = getRecipeArtifacts("standard");
    const beforeCatalog = structuredClone(artifacts.catalogConfigs);
    const { result, args } = setup();

    act(() => result.current.setPipelineConfig(structuredClone(defaultConfig.config)));

    const installed = vi.mocked(args.setCanonicalConfig).mock.calls[0]?.[0];
    expect(installed).toBeDefined();
    expect(installed).not.toBe(defaultConfig);
    expect(installed).toMatchObject({
      id: defaultConfig.id,
      name: defaultConfig.name,
      description: defaultConfig.description,
      recipe: defaultConfig.recipe,
      sortIndex: defaultConfig.sortIndex,
      latitudeBounds: defaultConfig.latitudeBounds,
    });
    expect(Object.isFrozen(installed)).toBe(true);
    expect(artifacts.catalogConfigs).toEqual(beforeCatalog);
  });

  it("resets only recipe values while preserving envelope identity, metadata, and latitude bounds", () => {
    const authored = {
      ...defaultConfig,
      id: "saved-config",
      name: "Saved Config",
      description: "User-authored metadata.",
      sortIndex: 41,
      latitudeBounds: { topLatitude: 67, bottomLatitude: -42 },
      config: { ...defaultConfig.config },
    };
    const { result, args } = setup(authored);

    act(() => result.current.setPipelineConfig(defaultConfig.config));

    expect(args.setCanonicalConfig).toHaveBeenCalledWith({
      ...authored,
      config: defaultConfig.config,
    });
  });

  it("imports one exact frozen envelope and leaves state unchanged on refusal", async () => {
    const { result, args } = setup();
    await act(async () => {
      await result.current.importFile(importEvent(JSON.stringify(defaultConfig)));
    });

    const imported = vi.mocked(args.installCanonicalConfig).mock.calls[0]?.[0];
    expect(imported).toEqual(defaultConfig);
    expect(Object.isFrozen(imported)).toBe(true);
    expect(imported).not.toHaveProperty("source");
    expect(imported).not.toHaveProperty("preset");

    vi.mocked(args.installCanonicalConfig).mockClear();
    await act(async () => {
      await result.current.importFile(
        importEvent(JSON.stringify({ canonicalConfig: defaultConfig }))
      );
    });

    expect(args.installCanonicalConfig).not.toHaveBeenCalled();
    expect(args.setCanonicalConfig).not.toHaveBeenCalled();
    expect(args.toast).toHaveBeenLastCalledWith(expect.stringContaining("Config import failed"), {
      variant: "error",
    });
  });
});
