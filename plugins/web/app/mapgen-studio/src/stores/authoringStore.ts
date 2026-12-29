import type { MapConfigEnvelope } from "@civ7/mapgen-config";
import type { WorldSettings } from "@civ7/mapgen-studio-ui/types";
import { canonicalValueDigest } from "@civ7/studio-run-workspace";
import { create } from "zustand";
import { type PersistStorage, persist, type StorageValue } from "zustand/middleware";
import { normalizeCiv7WorldSettings } from "../features/civ7Setup/mapSizes";
import { parseCiv7StudioSeed } from "../features/civ7Setup/seedPolicy";
import {
  type Civ7StudioSetupConfig,
  createDefaultCiv7StudioSetupConfig,
} from "../features/civ7Setup/setupConfig";
import { getRecipeDefaultCanonicalConfig } from "../features/configAuthoring/canonicalConfig";
import type { StartingCopy } from "../features/mapConfigSave/api";
import {
  loadStudioAuthoringState,
  retireStudioAuthoringState,
  STUDIO_AUTHORING_STATE_KEY,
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
};

export type AuthoringState = AuthoringData & {
  /**
   * The loaded config's values — a snapshot of `canonicalConfig.config` taken
   * at every whole-envelope INSTALL (recipe select, config select, import)
   * or SAVE ADOPTION, and untouched by working edits. It is the baseline all
   * working-change UI keys on (RecipePanel drift/rollback). Not persisted:
   * on boot it starts at the persisted working values — working-change
   * tracking restarts each session. (Deliberate: an identity-based catalog
   * re-derivation was tried and reverted — after a save-to-current it
   * resolved the id back to PRE-save values, so "Discard Changes" would have
   * silently destroyed saved work. Carrying drift across reloads needs the
   * baseline in the versioned authoring snapshot, not a boot-time guess.)
   */
  baselineConfig: MapConfigEnvelope["config"];
  /** Current compares the complete opening envelope. Reload starts from the restored draft. */
  startingCopy: StartingCopy;
  /** A whole-document load, including a same-ID import, replaces the Save target. */
  documentGeneration: number;
  authoringRevision: number;
  setWorldSettings: (next: Updater<WorldSettings>) => void;
  setSeed: (next: Updater<string>) => void;
  setGameSeed: (next: Updater<string>) => void;
  setSetupConfig: (next: Updater<Civ7StudioSetupConfig>) => void;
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
  installCanonicalConfig: (next: MapConfigEnvelope, projectCopy?: MapConfigEnvelope) => void;
  /**
   * Save adoption WITHOUT an install: a successful save-to-current makes the
   * just-saved values the loaded baseline, but must not touch the canonical
   * config (edits made while the save was in flight stay) and must not bump
   * `authoringRevision` (nothing authored changed — a bump would flip the
   * run-dirty state and trigger a redundant auto-run).
   */
  adoptSavedBaseline: (saved: MapConfigEnvelope) => void;
};

function baseline(copy: MapConfigEnvelope, mustExist: boolean) {
  return {
    baselineConfig: copy.config,
    startingCopy: { digest: canonicalValueDigest(copy), mustExist },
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
            ...baseline(snapshot.canonicalConfig, false),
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
        ...baseline(initial.canonicalConfig, false),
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
        setGameSeed: (next) =>
          set((state) => {
            const gameSeed = resolve(next, state.gameSeed);
            return parseCiv7StudioSeed(gameSeed).ok
              ? { gameSeed, authoringRevision: state.authoringRevision + 1 }
              : state;
          }),
        setSetupConfig: (next) =>
          set((state) => ({
            setupConfig: resolve(next, state.setupConfig),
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
            ...baseline(projectCopy ?? next, projectCopy !== undefined),
            documentGeneration: state.documentGeneration + 1,
            authoringRevision: state.authoringRevision + 1,
          })),
        adoptSavedBaseline: (saved) => set(baseline(saved, true)),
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
      }),
    }
  )
);
