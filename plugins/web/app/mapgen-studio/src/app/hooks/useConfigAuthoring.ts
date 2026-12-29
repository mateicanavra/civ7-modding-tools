import type { MapConfigEnvelope } from "@civ7/mapgen-config";
import type { PipelineConfig, SelectOption } from "@civ7/mapgen-studio-ui/types";
import { type ChangeEvent, useCallback, useEffect, useMemo, useRef } from "react";
import {
  admitCanonicalConfig,
  getRecipeDefaultCanonicalConfig,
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
import type { AuthoringState } from "../../stores/authoringStore";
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

  // Whole-envelope installs (recipe select, config select, import) refresh
  // the working-change baseline; pipeline edits below go through
  // `setCanonicalConfig` and leave it untouched.
  const install = useCallback(
    (next: MapConfigEnvelope) => {
      installCanonicalConfig(next);
    },
    [installCanonicalConfig]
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

  const selectRecipe = useCallback(
    (recipeId: string) => {
      const recipe = findRecipeArtifacts(recipeId);
      if (recipe === null) {
        toast(`Recipe is not available: ${recipeId}`, { variant: "error" });
        return;
      }
      install(getRecipeDefaultCanonicalConfig(recipeId));
    },
    [install, toast]
  );

  const exportConfig = useCallback(() => {
    const file = serializeMapConfigFile(canonicalConfig);
    downloadMapConfigFile(file.filename, file.json);
    toast("Config exported", { variant: "success", passive: true });
  }, [canonicalConfig, toast]);

  const openImport = useCallback(() => importInputRef.current?.click(), []);
  const importFile = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (file === undefined) return;
      const parsed = parseMapConfigFile(await file.text());
      if (!parsed.ok) {
        toast(`Config import failed: ${parsed.message}`, { variant: "error" });
        return;
      }
      install(parsed.value);
      toast("Config imported", { variant: "success" });
    },
    [install, toast]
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
