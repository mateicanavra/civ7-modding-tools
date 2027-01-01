// ============================================================================
// RECIPE PANEL
// ============================================================================
// Left sidebar for recipe selection and pipeline configuration.
// Fully controlled component - all options passed via props.
// Uses path-based patching for efficient state updates.
// ============================================================================

import { BookOpen, Eraser, Link, Power, RefreshCw, Save, Settings, Undo2 } from "lucide-react";
import React, { useId, useState } from "react";
import type { XSchema } from "typebox/schema";
import { LAYOUT } from "../../lib/layout.js";
import { useControllableState } from "../../lib/useControllableState.js";
import { cn } from "../../lib/utils.js";
import type { PipelineConfig, SelectOption } from "../../types/index.js";
import { DisclosureHeader } from "../composites/DisclosureHeader.js";
import { OptionSelect } from "../composites/OptionSelect.js";
import { setAtPath } from "../forms/pathUtils.js";
import type { StageRestoreRequest } from "../forms/rjsfTemplates.js";
import { SchemaConfigForm } from "../forms/SchemaConfigForm.js";
import { pointerToPath } from "../forms/schemaPresentation.js";
import { useConfigCollapse } from "../forms/useConfigCollapse.js";
import { Button } from "../ui/button.js";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog.js";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu.js";
import { IconButton } from "../ui/icon-button.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip.js";
import { MapPicker, type MapPickerProps } from "./MapPicker.js";
import { type PreviewImpact, PreviewImpactDialog } from "./PreviewImpact.js";
import { formatMapConfigSaveDeployPhaseLabel, type SaveDisplay } from "./statusLabels.js";
// ============================================================================
// Props
// ============================================================================
export interface RecipePanelProps {
  previewImpact?: PreviewImpact;
  /** Current pipeline configuration */
  config: PipelineConfig;
  /**
   * The loaded config's values (as selected/imported, before working edits).
   * Baseline for every working-change signal in the config form: stage
   * rollback gating and per-field drift + undo. Omitted ⇒ no working-change
   * tracking (reset-to-defaults stays available).
   */
  baselineConfig?: PipelineConfig;
  /** Config schema (recipe artifacts) */
  configSchema: XSchema;
  /** Path-based patch callback for efficient state updates */
  onConfigChange: (next: PipelineConfig) => void;
  /** Available recipe options */
  recipeOptions: ReadonlyArray<SelectOption>;
  mapPicker: MapPickerProps;
  /** A point-in-time read of the saved project, independent of Save receipts. */
  installationCheck?: {
    name: string;
    id: string;
    pending: boolean;
    message?: string;
    onCheck(): void;
  };
  /** Focus the top-level setting shared by the selected step’s direct paths, if any. */
  focusRoot?: string;
  /** Active recipe identity */
  recipeId: string;
  /** Installs the selected recipe's complete default config. */
  onRecipeChange: (recipeId: string) => void;
  /** A new recipe has no target to overwrite or previous project to recover. */
  isUnnamedDraft?: boolean;
  /** Callback to save the active config to its current identity */
  onSaveToCurrent?: () => void;
  /** Callback to save the active config under a new identity */
  onSaveAsNew?: () => void;
  /** An unresolved save permits status reads, not another submission. */
  onCheckSaveStatus?: () => void;
  /** A previous submission is separate from the editable map after a reload. */
  saveReview?: {
    target?: { name: string; id: string };
    requestId?: string;
    message: string;
    onKeepDraft(): void;
  };
  /** Callback to import a complete config */
  onImportConfig: () => void;
  /** Callback to export the active complete config */
  onExportConfig: () => void;
  /** Whether config save/deploy is running */
  isSaveDeployRunning?: boolean;
  /** Current config save/deploy status */
  saveDeployStatus?: Pick<SaveDisplay, "phase"> | null;
  /** Whether save actions are disabled by another Studio operation */
  isSaveDisabled?: boolean;
  /** Whether settings have changed since last run */
  isDirty: boolean;
  /** Whether config editing is enabled (optional controlled mode) */
  configEditingEnabled?: boolean;
  /** Callback when config editing enablement changes (optional controlled mode) */
  onConfigEditingEnabledChange?: (enabled: boolean) => void;
  /** Whether the recipe section is collapsed (optional controlled mode) */
  recipeCollapsed?: boolean;
  /** Callback when recipe collapsed changes (optional controlled mode) */
  onRecipeCollapsedChange?: (collapsed: boolean) => void;
  /** Whether the config section is collapsed (optional controlled mode) */
  configCollapsed?: boolean;
  /** Callback when config collapsed changes (optional controlled mode) */
  onConfigCollapsedChange?: (collapsed: boolean) => void;
}
// ============================================================================
// Main Component
// ============================================================================
export const RecipePanel: React.FC<RecipePanelProps> = ({
  previewImpact,
  config,
  baselineConfig,
  configSchema,
  onConfigChange,
  recipeOptions,
  mapPicker,
  installationCheck,
  focusRoot,
  recipeId,
  onRecipeChange,
  isUnnamedDraft,
  onSaveToCurrent,
  onSaveAsNew,
  onCheckSaveStatus,
  saveReview,
  onImportConfig,
  onExportConfig,
  isSaveDeployRunning = false,
  saveDeployStatus,
  isSaveDisabled = false,
  isDirty,
  configEditingEnabled: configEditingEnabledProp,
  onConfigEditingEnabledChange,
  recipeCollapsed: recipeCollapsedProp,
  onRecipeCollapsedChange,
  configCollapsed: configCollapsedProp,
  onConfigCollapsedChange,
}) => {
  // ==========================================================================
  // Local State
  // ==========================================================================
  // Instance-scoped section ids: the panel renders on docs pages and in design
  // compositions where multiple instances coexist — hardcoded ids would
  // cross-wire the disclosure headers' aria-controls between instances.
  const uid = useId();
  const recipeSectionId = `${uid}-recipe-section`;
  const configSectionId = `${uid}-config-section`;
  const [showAllSteps, setShowAllSteps] = useState(false);
  // Scoped restore (flat-and-flush delta 5, re-cut): the confirmation dialog
  // is owned here but always targets ONE stage. The request carries the
  // values confirming applies — the loaded-config slice for a rollback, the
  // stage's schema defaults for a defaults reset — captured at request time
  // by the template (which resolved them once for its own gating; the panel
  // never re-resolves — one authority path). `mode` picks the dialog copy.
  // Null ⇒ closed. There is no global reset affordance.
  const [stageRestoreTarget, setStageRestoreTarget] = useState<StageRestoreRequest | null>(null);
  const [showSaveMenu, setShowSaveMenu] = useState(false);

  const [configEditingEnabled, setConfigEditingEnabled] = useControllableState({
    value: configEditingEnabledProp,
    defaultValue: true,
    onChange: onConfigEditingEnabledChange,
  });
  const [recipeCollapsed, setRecipeCollapsed] = useControllableState({
    value: recipeCollapsedProp,
    defaultValue: false,
    onChange: onRecipeCollapsedChange,
  });
  const [configCollapsed, setConfigCollapsed] = useControllableState({
    value: configCollapsedProp,
    defaultValue: false,
    onChange: onConfigCollapsedChange,
  });
  const saveActionDisabled = !saveReview && (isSaveDisabled || isSaveDeployRunning);
  const saveLabel = saveDeployStatus
    ? formatMapConfigSaveDeployPhaseLabel(saveDeployStatus.phase)
    : "Save & Deploy Config";
  const fileOnly = Boolean(saveReview || onCheckSaveStatus || (!onSaveToCurrent && !onSaveAsNew));
  const saveAsOnly = !fileOnly && !onSaveToCurrent && !isUnnamedDraft;
  const saveHintId = useId();
  const saveHint = "Save a new map to keep your edits. Reopen a project map to start over.";
  const saveTitle = fileOnly
    ? "Import or export a config"
    : isSaveDeployRunning
      ? `Save & Deploy Config: ${saveLabel}`
      : saveActionDisabled
        ? "Save unavailable while another operation is running"
        : saveAsOnly
          ? saveHint
          : "Save & Deploy Config";

  // Close the save menu the instant the action transitions to disabled. Done
  // during render via the store-prev-value pattern rather than in an effect
  // (react-hooks/set-state-in-effect). Parity with the prior effect: it fires
  // only on the disabled transition; mount is a no-op (the menu starts closed)
  // and the menu stays closed across a later re-enable, exactly as before.
  const [prevSaveActionDisabled, setPrevSaveActionDisabled] = useState(saveActionDisabled);
  if (saveActionDisabled !== prevSaveActionDisabled) {
    setPrevSaveActionDisabled(saveActionDisabled);
    if (saveActionDisabled) setShowSaveMenu(false);
  }
  // ==========================================================================
  // Derived State
  // ==========================================================================
  const focusPath = !showAllSteps && focusRoot ? [focusRoot] : null;
  // Config-object collapse (Pass-4): collapsed by default with manual expand;
  // the focused stage root defaults expanded.
  const collapse = useConfigCollapse({
    focusRootPointer: focusPath ? `/${focusPath.join("/")}` : null,
  });
  const confirmStageRestore = () => {
    if (!stageRestoreTarget) return;
    const path = pointerToPath(stageRestoreTarget.pointer);
    onConfigChange(setAtPath(config, path, stageRestoreTarget.values) as PipelineConfig);
    setStageRestoreTarget(null);
  };
  // ==========================================================================
  // Styles
  // ==========================================================================
  // Token-driven chrome; theme follows the single `.dark` class. The dock
  // floats over the deck.gl map, so it rides the `popover` tier; the sunken
  // section sits on `surface-sunken`.
  const panelBg = "bg-popover/95";
  const panelBorder = "border-border";
  const sectionBg = "bg-surface-sunken/80";
  const textPrimary = "text-foreground";
  const textSecondary = "text-muted-foreground";
  const textMuted = "text-muted-foreground/70";
  const borderColor = "border-border";
  const borderSubtle = "border-border-subtle";
  // ==========================================================================
  // Render
  // ==========================================================================
  return (
    <>
      {/* Width comes from the LAYOUT geometry authority (Pass-2: 340px); height
          shrinks to fit but is capped by the dock's header→footer column
          (`max-h-full`). pointer-events-auto restores interactivity inside the
          pass-through dock. */}
      <div
        style={{ width: LAYOUT.PANEL_WIDTH }}
        className={cn(
          "flex flex-col max-h-full rounded-lg border overflow-hidden shadow-lg backdrop-blur-sm pointer-events-auto",
          panelBg,
          panelBorder
        )}
      >
        {/* Header */}
        <div className={cn("flex-shrink-0 border-b", borderSubtle)}>
          <DisclosureHeader
            className="px-4 py-2.5"
            chevron={false}
            expanded={!recipeCollapsed}
            onToggle={() => setRecipeCollapsed(!recipeCollapsed)}
            controls={recipeSectionId}
            icon={<BookOpen className={cn("w-4 h-4 shrink-0", textSecondary)} aria-hidden="true" />}
            title={<span className={cn("text-[13px] font-semibold", textPrimary)}>Recipe</span>}
            trailing={
              isDirty ? (
                <span className="text-[9px] font-medium uppercase tracking-wider text-primary">
                  Modified
                </span>
              ) : null
            }
          />
        </div>

        {/* Recipe and complete-config selection */}
        {!recipeCollapsed && (
          <div
            id={recipeSectionId}
            className={cn("flex-shrink-0 px-4 py-3 space-y-2 border-b", borderSubtle)}
          >
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  "text-label font-medium uppercase tracking-wider w-14 shrink-0",
                  textMuted
                )}
              >
                Recipe
              </span>
              <OptionSelect
                value={recipeId}
                onValueChange={onRecipeChange}
                ariaLabel="Recipe"
                options={recipeOptions.map((opt) => ({
                  value: opt.value,
                  label: opt.label,
                }))}
                className="flex-1"
              />
            </div>

            <div className="flex items-center gap-3">
              <span
                className={cn(
                  "text-label font-medium uppercase tracking-wider w-14 shrink-0",
                  textMuted
                )}
              >
                Map
              </span>
              <MapPicker {...mapPicker} />
            </div>
            {installationCheck && (
              <section aria-label="Installation check" className="space-y-1 text-data">
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={installationCheck.pending}
                    onClick={installationCheck.onCheck}
                  >
                    Check installation
                  </Button>
                  <span className="text-muted-foreground">Saved copy only</span>
                </div>
                <div
                  role="status"
                  className="max-h-[22dvh] overflow-y-auto [overflow-wrap:anywhere]"
                >
                  {(installationCheck.pending || installationCheck.message) && (
                    <>
                      <p className="font-medium">
                        {installationCheck.name} ({installationCheck.id})
                      </p>
                      <p>
                        {installationCheck.pending
                          ? "Checking installation…"
                          : installationCheck.message}
                      </p>
                      <p className="text-muted-foreground">
                        Full catalog including the menu and other maps. Unsaved edits excluded.
                      </p>
                    </>
                  )}
                </div>
              </section>
            )}
          </div>
        )}

        {/* Config Section Header. Its border-b belongs to the EXPANDED
            content below it — when the section is collapsed the footer's own
            border-t is the next boundary, and keeping this one would stack a
            double hairline. */}
        <div className={cn("flex-shrink-0", !configCollapsed && "border-b", borderSubtle)}>
          <DisclosureHeader
            className="px-4 py-2.5"
            chevron={false}
            expanded={!configCollapsed}
            onToggle={() => setConfigCollapsed(!configCollapsed)}
            controls={configSectionId}
            icon={<Settings className={cn("w-4 h-4 shrink-0", textSecondary)} aria-hidden="true" />}
            title={<span className={cn("text-[13px] font-semibold", textPrimary)}>Config</span>}
            actions={
              <>
                {previewImpact && <PreviewImpactDialog report={previewImpact} />}
                {/* Overrides toggle (flat-and-flush delta 3): ONE icon-only
                    control — a fixed Power glyph whose highlight alone carries
                    on/off, matching the row's other icon buttons. As a sibling
                    of the trigger its clicks never reach the toggle. */}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <IconButton
                      onClick={() => setConfigEditingEnabled(!configEditingEnabled)}
                      aria-pressed={configEditingEnabled}
                      aria-label={configEditingEnabled ? "Disable Overrides" : "Enable Overrides"}
                      active={configEditingEnabled}
                    >
                      <Power className="w-3.5 h-3.5" aria-hidden="true" />
                    </IconButton>
                  </TooltipTrigger>
                  <TooltipContent>
                    {configEditingEnabled ? "Disable Overrides" : "Enable Overrides"}
                  </TooltipContent>
                </Tooltip>

                {/* Step-visibility toggle. Chain-link glyph (delta 4): "these
                    steps are shown together", not camera focus. */}
                {focusRoot !== undefined && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <IconButton
                        onClick={() => setShowAllSteps(!showAllSteps)}
                        aria-label={showAllSteps ? "Focus Current Step" : "Show All Steps"}
                        aria-pressed={showAllSteps}
                        active={!showAllSteps}
                      >
                        <Link className="w-3.5 h-3.5" aria-hidden="true" />
                      </IconButton>
                    </TooltipTrigger>
                    <TooltipContent>
                      {showAllSteps ? "Focus Current Step" : "Show All Steps"}
                    </TooltipContent>
                  </Tooltip>
                )}
              </>
            }
          />
        </div>

        {/* Config Content */}
        {!configCollapsed && (
          <div id={configSectionId} className="flex-1 overflow-y-auto overflow-x-hidden">
            {/* Config form (flat-and-flush delta 1): flush — no horizontal
              gutter, so stage rows and dividers run edge-to-edge, and no
              trailing padding — the footer's own hairline closes the last
              row (a padded strip here read as a broken slab whenever the
              panel shrank to fit). */}
            <div
              className={cn(
                focusRoot === undefined && "px-4 pb-3",
                !configEditingEnabled && "opacity-40 pointer-events-none select-none"
              )}
            >
              <SchemaConfigForm
                schema={configSchema}
                value={config}
                baseline={baselineConfig}
                focusPath={focusPath}
                disabled={!configEditingEnabled}
                collapse={collapse}
                onStageRestoreRequest={setStageRestoreTarget}
                onChange={(next) => onConfigChange(next)}
              />
            </div>
          </div>
        )}

        {/* Footer */}
        <div className={cn("flex-shrink-0 px-4 py-2.5 border-t", borderColor, sectionBg)}>
          {saveReview && (
            <section
              aria-label="Previous Save"
              className="mb-2 grid max-h-[32dvh] gap-1 overflow-y-auto text-data [overflow-wrap:anywhere]"
            >
              <div role="status">
                <p className="font-medium">
                  {saveReview.target
                    ? `Submitted: ${saveReview.target.name} (${saveReview.target.id})`
                    : "Previous Save"}
                </p>
                <p>{saveReview.message}</p>
                <p>
                  Editing: {mapPicker.draft.name} ({mapPicker.draft.id})
                </p>
              </div>
              {saveReview.requestId && (
                <span className="font-mono text-muted-foreground">{saveReview.requestId}</span>
              )}
              <Button variant="outline" onClick={saveReview.onKeepDraft}>
                Keep draft for Save As
              </Button>
            </section>
          )}
          <div className="flex items-center gap-2">
            {/*
              Save & Deploy menu — Radix `DropdownMenu` (role=menu/menuitem,
              Escape, arrow-key roving focus, focus trap + restore for free). The
              Actions map directly to the repo-backed save and portable
              import/export boundaries. Radix closes on select; the controlled
              open state lets disabled transitions force-close it.

              A timed-out submission keeps import/export and status reads
              available without enabling either Save action.
            */}
            {onCheckSaveStatus && (
              <Button variant="outline" className="flex-1 border-0" onClick={onCheckSaveStatus}>
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                Check status
              </Button>
            )}
            <DropdownMenu open={showSaveMenu} onOpenChange={setShowSaveMenu}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    {/* Flush trigger (flat-and-flush delta 2): full-width,
                        borderless, transparent — the hover/active life comes
                        from the outline variant it still rides. */}
                    <Button
                      variant="outline"
                      disabled={saveActionDisabled}
                      className={cn(
                        "flex-1 w-full border-0",
                        isSaveDeployRunning && "opacity-70 cursor-wait"
                      )}
                    >
                      <Save className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {fileOnly ? "File" : saveAsOnly ? "Save & Deploy As" : "Save & Deploy"}
                      </span>
                    </Button>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent>{saveTitle}</TooltipContent>
              </Tooltip>

              <DropdownMenuContent align="end" side="top" className={saveAsOnly ? "w-56" : "w-36"}>
                {saveAsOnly && (
                  <p id={saveHintId} className="px-2 py-1.5 text-data text-muted-foreground">
                    {saveHint}
                  </p>
                )}
                {!saveReview && onSaveToCurrent && (
                  <DropdownMenuItem
                    disabled={!!onCheckSaveStatus}
                    onSelect={() => onSaveToCurrent()}
                  >
                    Save & Deploy
                  </DropdownMenuItem>
                )}
                {!saveReview && onSaveAsNew && (
                  <DropdownMenuItem
                    aria-describedby={saveAsOnly ? saveHintId : undefined}
                    disabled={!!onCheckSaveStatus}
                    onSelect={() => onSaveAsNew()}
                  >
                    Save & Deploy As…
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onSelect={() => onExportConfig()}>Export…</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => onImportConfig()}>Import…</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>

      {/* Stage Restore Confirmation Dialog — copy names the one stage it
          acts on and follows the request's mode: a rollback discards working
          changes back to the loaded config's values; a defaults reset
          restores the recipe's defaults. Confirming patches only that stage. */}
      <Dialog
        open={stageRestoreTarget !== null}
        onOpenChange={(open) => {
          if (!open) setStageRestoreTarget(null);
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {stageRestoreTarget?.mode === "rollback" ? (
                <>
                  <Undo2 className="w-4 h-4" />
                  Discard Changes to {stageRestoreTarget?.label}
                </>
              ) : (
                <>
                  <Eraser className="w-4 h-4" />
                  Reset {stageRestoreTarget?.label} to Defaults
                </>
              )}
            </DialogTitle>
            <DialogDescription>
              {stageRestoreTarget?.mode === "rollback"
                ? `This will discard your working changes to ${stageRestoreTarget?.label}, restoring the values from the selected config.`
                : `This will reset ${stageRestoreTarget?.label} to the recipe's default values.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button variant="destructive" onClick={confirmStageRestore}>
              {stageRestoreTarget?.mode === "rollback" ? "Discard" : "Reset"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};
