import { canonicalMapConfigDigest } from "@civ7/mapgen-catalog/digest";
import type { MapConfigEnvelope } from "@civ7/mapgen-config";
import type { WorldSettings } from "@civ7/mapgen-studio-ui/types";
import { create } from "zustand";
import { type PersistStorage, persist, type StorageValue } from "zustand/middleware";
import { normalizeCiv7WorldSettings } from "../features/civ7Setup/mapSizes";
import { parseCiv7StudioSeed } from "../features/civ7Setup/seedPolicy";
import {
  type Civ7StudioSetupConfig,
  createDefaultCiv7StudioSetupConfig,
  hasStudioSetupOptions,
} from "../features/civ7Setup/setupConfig";
import { getRecipeDefaultCanonicalConfig } from "../features/configAuthoring/canonicalConfig";
import type { StartingCopy } from "../features/mapConfigSave/api";
import {
  loadStudioAuthoringState,
  retireStudioAuthoringState,
  STUDIO_AUTHORING_STATE_KEY,
  type StudioAuthoringStateSnapshot,
  saveStudioAuthoringState,
} from "../features/studioState/persistence";
import { DEFAULT_STUDIO_RECIPE_ID } from "../recipes/catalog";

type Updater<T> = T | ((previous: T) => T);

function resolve<T>(updater: Updater<T>, previous: T): T {
  return typeof updater === "function" ? (updater as (value: T) => T)(previous) : updater;
}

type AuthoringData = {
  worldSettings: WorldSettings;
  seed: string;
  gameSeed: string;
  setupConfig: Civ7StudioSetupConfig;
  canonicalConfig: MapConfigEnvelope;
  projectCopy: StudioAuthoringStateSnapshot["projectCopy"];
};

export type AuthoringState = AuthoringData & {
  /** Project edits compare and roll back to the opened or last confirmed copy, even after reload. */
  baselineConfig: MapConfigEnvelope["config"];
  /** Only a known origin supplies a comparison for a fresh Save to Current. */
  startingCopy: StartingCopy | null;
  /** A whole-document load, including a same-ID import, replaces the Save target. */
  documentGeneration: number;
  authoringRevision: number;
  setWorldSettings: (next: Updater<WorldSettings>) => void;
  setSeed: (next: Updater<string>) => void;
  /** Incomplete field text pauses preview. Only the last valid seed belongs in persisted setup. */
  invalidGameSeed: string | null;
  editGameSeed: (text: string) => void;
  setGameSeed: (next: Updater<string>) => void;
  setSetupConfig: (next: Updater<Civ7StudioSetupConfig>) => void;
  /** One reversible setup edit in this document. Neither field is persisted. */
  setupBeforeClear: Civ7StudioSetupConfig | null;
  manualPreviewRevision: number | null;
  clearSetupOptions: (expected: Civ7StudioSetupConfig) => void;
  undoClearSetupOptions: (expected: Civ7StudioSetupConfig) => void;
  /**
   * Working-config updates (edits, path patches): the envelope changes, the
   * baseline does NOT. Whole-envelope installs go through
   * `installCanonicalConfig` instead — routing an install through this setter
   * would leave stale drift indicators against the previous config.
   */
  setCanonicalConfig: (next: Updater<MapConfigEnvelope>) => void;
  /**
   * A project open or confirmed Save As supplies the observed project copy.
   * It may differ from the working draft if the author kept editing.
   */
  installCanonicalConfig: (
    next: MapConfigEnvelope,
    projectCopy?: MapConfigEnvelope | "unnamed"
  ) => void;
  /**
   * Save adoption WITHOUT an install: a successful save-to-current makes the
   * just-saved values the loaded baseline, but must not touch the canonical
   * config (edits made while the save was in flight stay) and must not bump
   * `authoringRevision` (nothing authored changed — a bump would flip the
   * run-dirty state and trigger a redundant auto-run).
   */
  adoptSavedBaseline: (saved: MapConfigEnvelope) => void;
};

function baseline(draft: MapConfigEnvelope, projectCopy: AuthoringData["projectCopy"]) {
  const copy = typeof projectCopy === "string" ? draft : projectCopy;
  return {
    projectCopy,
    baselineConfig: copy.config,
    startingCopy:
      projectCopy === "unverified" || projectCopy === "unnamed"
        ? null
        : { digest: canonicalMapConfigDigest(copy), mustExist: projectCopy !== "standalone" },
  };
}

function buildInitialAuthoringData(): AuthoringData {
  return {
    worldSettings: {
      mapSize: "MAPSIZE_STANDARD",
      playerCount: 6,
      resources: "balanced",
    },
    seed: "123",
    gameSeed: "123",
    setupConfig: createDefaultCiv7StudioSetupConfig(),
    canonicalConfig: getRecipeDefaultCanonicalConfig(DEFAULT_STUDIO_RECIPE_ID),
    projectCopy: "unnamed",
  };
}

const authoringPersistStorage: PersistStorage<AuthoringData> = {
  getItem: (): StorageValue<AuthoringData> | null => {
    const snapshot = loadStudioAuthoringState();
    return snapshot === null
      ? null
      : {
          state: {
            worldSettings: snapshot.worldSettings,
            seed: snapshot.seed,
            gameSeed: snapshot.gameSeed,
            setupConfig: snapshot.setupConfig,
            canonicalConfig: snapshot.canonicalConfig,
            ...baseline(snapshot.canonicalConfig, snapshot.projectCopy),
          },
        };
  },
  setItem: (_name, value): void => saveStudioAuthoringState(value.state),
  removeItem: (): void => retireStudioAuthoringState(),
};

/** Owns persistent authored launch state and increments revision on every user-visible mutation. */
export const useAuthoringStore = create<AuthoringState>()(
  persist(
    (set) => {
      const initial = buildInitialAuthoringData();
      return {
        ...initial,
        ...baseline(initial.canonicalConfig, initial.projectCopy),
        documentGeneration: 0,
        authoringRevision: 0,
        setWorldSettings: (next) =>
          set((state) => ({
            worldSettings: normalizeCiv7WorldSettings(resolve(next, state.worldSettings)),
            authoringRevision: state.authoringRevision + 1,
          })),
        setSeed: (next) =>
          set((state) => ({
            seed: resolve(next, state.seed),
            authoringRevision: state.authoringRevision + 1,
          })),
        invalidGameSeed: null,
        editGameSeed: (text) =>
          set((state) => ({
            ...(parseCiv7StudioSeed(text).ok
              ? { gameSeed: text, invalidGameSeed: null }
              : { invalidGameSeed: text }),
            authoringRevision: state.authoringRevision + 1,
          })),
        setGameSeed: (next) =>
          set((state) => {
            const gameSeed = resolve(next, state.gameSeed);
            return parseCiv7StudioSeed(gameSeed).ok
              ? { gameSeed, invalidGameSeed: null, authoringRevision: state.authoringRevision + 1 }
              : state;
          }),
        setupBeforeClear: null,
        manualPreviewRevision: null,
        clearSetupOptions: (expected) =>
          set((state) => {
            if (state.setupConfig !== expected || !hasStudioSetupOptions(expected)) return state;
            const revision = state.authoringRevision + 1;
            return {
              setupBeforeClear: expected,
              setupConfig: createDefaultCiv7StudioSetupConfig(),
              authoringRevision: revision,
              manualPreviewRevision: revision,
            };
          }),
        undoClearSetupOptions: (expected) =>
          set((state) => {
            if (state.setupConfig !== expected || !state.setupBeforeClear) return state;
            const revision = state.authoringRevision + 1;
            return {
              setupConfig: state.setupBeforeClear,
              setupBeforeClear: null,
              authoringRevision: revision,
              manualPreviewRevision: revision,
            };
          }),
        setSetupConfig: (next) =>
          set((state) => ({
            setupConfig: resolve(next, state.setupConfig),
            setupBeforeClear: null,
            authoringRevision: state.authoringRevision + 1,
          })),
        setCanonicalConfig: (next) =>
          set((state) => ({
            canonicalConfig: resolve(next, state.canonicalConfig),
            authoringRevision: state.authoringRevision + 1,
          })),
        installCanonicalConfig: (next, projectCopy) =>
          set((state) => ({
            canonicalConfig: next,
            ...baseline(next, projectCopy ?? "standalone"),
            documentGeneration: state.documentGeneration + 1,
            setupBeforeClear: null,
            authoringRevision: state.authoringRevision + 1,
          })),
        adoptSavedBaseline: (saved) => set(baseline(saved, saved)),
      };
    },
    {
      name: STUDIO_AUTHORING_STATE_KEY,
      storage: authoringPersistStorage,
      partialize: (state): AuthoringData => ({
        worldSettings: state.worldSettings,
        seed: state.seed,
        gameSeed: state.gameSeed,
        setupConfig: state.setupConfig,
        canonicalConfig: state.canonicalConfig,
        projectCopy: state.projectCopy,
      }),
    }
  )
);
