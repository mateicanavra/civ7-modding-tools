import type { MapConfigEnvelope } from "@civ7/mapgen-config";
import type { PipelineConfig, SelectOption } from "@civ7/mapgen-studio-ui/types";
import { type ChangeEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  admitCanonicalConfig,
  getRecipeDefaultCanonicalConfig,
  hasRecipePlaceholder,
  replaceCanonicalConfig,
} from "../../features/configAuthoring/canonicalConfig";
import {
  downloadMapConfigFile,
  parseMapConfigFile,
  serializeMapConfigFile,
} from "../../features/configAuthoring/importExport";
import {
  findRecipeArtifacts,
  getRecipeArtifacts,
  STUDIO_RECIPE_OPTIONS,
} from "../../recipes/catalog";
import { type AuthoringState, useAuthoringStore } from "../../stores/authoringStore";
import { useMapPicker } from "./useMapPicker";
import type { ToastFn } from "./useToast";

export type UseConfigAuthoringArgs = Readonly<{
  canonicalConfig: MapConfigEnvelope;
  /** Working-config updates: the baseline stays put. */
  setCanonicalConfig: AuthoringState["setCanonicalConfig"];
  /** Whole-envelope installs: refreshes the working-change baseline too. */
  installCanonicalConfig: AuthoringState["installCanonicalConfig"];
  toast: ToastFn;
}>;

export type UseConfigAuthoringResult = Readonly<{
  recipeArtifacts: ReturnType<typeof getRecipeArtifacts>;
  recipeOptions: ReadonlyArray<SelectOption>;
  pipelineConfig: PipelineConfig;
  configIsAdmitted: boolean;
  setPipelineConfig: (next: PipelineConfig) => void;
  selectRecipe: (recipeId: string) => void;
  importInputRef: React.RefObject<HTMLInputElement | null>;
  openImport: () => void;
  importFile: (event: ChangeEvent<HTMLInputElement>) => Promise<void>;
  exportConfig: () => void;
}> &
  ReturnType<typeof useMapPicker>;

/** Coordinates recipe selection plus canonical config import, export, and replacement actions. */
export function useConfigAuthoring(args: UseConfigAuthoringArgs): UseConfigAuthoringResult {
  const { canonicalConfig, setCanonicalConfig, installCanonicalConfig, toast } = args;
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const recipeArtifacts = getRecipeArtifacts(canonicalConfig.recipe);
  const pipelineConfig = canonicalConfig.config;
  const configIsAdmitted = useMemo(
    () => admitCanonicalConfig(canonicalConfig) !== undefined,
    [canonicalConfig]
  );
  useEffect(() => {
    if (!configIsAdmitted) {
      toast(
        "Saved config is no longer supported. Export it or select a current config before running.",
        {
          variant: "error",
        }
      );
    }
  }, [configIsAdmitted, toast]);

  const recipeOptions = useMemo(
    () => STUDIO_RECIPE_OPTIONS.map((recipe) => ({ value: recipe.id, label: recipe.label })),
    []
  );
  const picker = useMapPicker(
    canonicalConfig,
    recipeArtifacts.catalogConfigs,
    installCanonicalConfig
  );

  const setPipelineConfig = useCallback(
    (next: PipelineConfig) => {
      if (!configIsAdmitted) return;
      const updated = replaceCanonicalConfig(canonicalConfig, next);
      if (updated === undefined) {
        toast("Config edit failed: the value is invalid for this recipe.", { variant: "error" });
        return;
      }
      setCanonicalConfig(updated);
    },
    [canonicalConfig, configIsAdmitted, setCanonicalConfig, toast]
  );

  const { confirmRecipe } = picker;
  const selectRecipe = useCallback(
    (recipeId: string) => {
      const recipe = findRecipeArtifacts(recipeId);
      if (recipe === null) {
        toast(`Recipe is not available: ${recipeId}`, { variant: "error" });
        return;
      }
      const next = getRecipeDefaultCanonicalConfig(recipeId);
      if (recipeId !== canonicalConfig.recipe) confirmRecipe(next);
      else installCanonicalConfig(next, "unnamed");
    },
    [canonicalConfig.recipe, confirmRecipe, installCanonicalConfig, toast]
  );

  const exportConfig = useCallback(() => {
    const file = serializeMapConfigFile(canonicalConfig);
    downloadMapConfigFile(file.filename, file.json);
    toast("Config exported", { variant: "success", passive: true });
  }, [canonicalConfig, toast]);

  // A newer selection supersedes a pending read even if that selection fails.
  // Closing the picker without choosing a file leaves the previous read alone.
  const importSequence = useRef(0);
  useLayoutEffect(() => {
    return () => {
      importSequence.current += 1;
    };
  }, []);

  const openImport = useCallback(() => importInputRef.current?.click(), []);
  const importFile = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (file === undefined) return;
      const selection = ++importSequence.current;
      const { authoringRevision, documentGeneration } = useAuthoringStore.getState();
      let text: string | null;
      try {
        text = await file.text();
      } catch {
        text = null;
      }

      if (selection !== importSequence.current) return;
      // A store edit or same-ID replacement can precede the next render.
      const current = useAuthoringStore.getState();
      if (
        current.authoringRevision !== authoringRevision ||
        current.documentGeneration !== documentGeneration
      ) {
        toast("Import skipped because your draft changed. Select the file again to replace it.", {
          variant: "info",
        });
        return;
      }
      if (text === null) {
        toast("Could not read the config file. Check that it is accessible and try again.", {
          variant: "error",
        });
        return;
      }
      const parsed = parseMapConfigFile(text);
      if (!parsed.ok) {
        toast(`Config import failed: ${parsed.message}`, { variant: "error" });
        return;
      }
      installCanonicalConfig(
        parsed.value,
        hasRecipePlaceholder(parsed.value) ? "unnamed" : undefined
      );
      toast("Config imported", { variant: "success" });
    },
    [installCanonicalConfig, toast]
  );

  return {
    recipeArtifacts,
    recipeOptions,
    ...picker,
    pipelineConfig,
    configIsAdmitted,
    setPipelineConfig,
    selectRecipe,
    importInputRef,
    openImport,
    importFile,
    exportConfig,
  };
}
