/**
 * `@civ7/mapgen-studio-ui` — public barrel (value-clean; structure-rewire §3.5).
 *
 * B2 surface: the 16 primitives (15 shadcn `components/ui` + FieldRow) and the
 * lib foundation (`cn`, `useResolvedTheme`/`resolveThemeFromDom`, `LAYOUT`).
 * B3 surface: the composites (AppBrand, AppFooter, StageViewTabs,
 * SegmentedControl, ViewControls, ZoomControls, WaterStatsSection, OptionSelect,
 * DisclosureHeader, EmptyState, ErrorBanner, MapConfigSaveDialog) + layout
 * (LeftDock, RightDock).
 * B4 surface: the forms group (11: the 7 config widgets + the 3 BrowserConfig
 * templates + SchemaConfigForm) with `configWidgets` and the public
 * `useConfigCollapse` collapse engine (SchemaConfigForm's documented
 * `data-config-*`/`configContentId` counterpart — structure-rewire §3.5).
 * SchemaForm stays internal: it is the five-module unit's private core
 * (SchemaConfigForm is the public engine; §3.5 lists no SchemaForm export).
 * B5 surface: the panels (ExplorePanel, GameConsole, RecipePanel) + the
 * recipe-dag split's PipelineStage (owns `RecipeDagLoadStatus`; the layout/
 * presentation modules stay internal) + the `panels/statusLabels` formatters
 * (the split-formatter module — the four functions the panels and StudioShell
 * word operation status with, plus the re-homed `RunInGameRelation` union).
 * `parseArtifactPresentation` is additionally public for the app's recipe-
 * corpus classification contract test (every served artifact id must classify
 * into a semantic icon domain — the test pairs the app's DAG service with the
 * package's parser).
 * B6 surface: AppHeader (E4a redesign — props-driven view over the
 * `AppHeaderSetupState` view-model + intent callbacks; the app container owns
 * the setup-config updates and the difficulty double-write).
 * Templates surface (operating-model wave): StudioShellLayout — the studio
 * shell as a slot-based canonical assembly (the graduation path for
 * reference explorations; README.md → Operating model).
 * Each branch adds its exports here and raises the `verify` export floor.
 * Final surface: the design-synced components (+ TooltipProvider and the
 * lib exports — `cn`, `useResolvedTheme`, `LAYOUT`, statusLabels formatters,
 * `useConfigCollapse`).
 *
 * `toast` is exported (LEDGER adjudication 8, amended 2026-07-21): the design
 * bundle inlines its own sonner copy, so a `toast` imported from "sonner" by a
 * design would be a second instance that never reaches the bundle's `Toaster`
 * — the two must ship on one surface. Repo consumers may keep importing
 * "sonner" directly. Still deliberately ABSENT: app-domain values of any kind.
 */

// composites
export {
  AppBrand,
  type AppBrandLink,
  type AppBrandProps,
} from "./components/composites/AppBrand.js";
export { AppFooter, type AppFooterProps } from "./components/composites/AppFooter.js";
export {
  AppHeader,
  type AppHeaderProps,
  type AppHeaderSetupState,
} from "./components/composites/AppHeader.js";
export {
  DisclosureHeader,
  type DisclosureHeaderProps,
} from "./components/composites/DisclosureHeader.js";
export { EmptyState, type EmptyStateProps } from "./components/composites/EmptyState.js";
export { ErrorBanner, type ErrorBannerProps } from "./components/composites/ErrorBanner.js";
export {
  MapConfigSaveDialog,
  type MapConfigSaveDialogProps,
} from "./components/composites/MapConfigSaveDialog.js";
export { OptionSelect, type OptionSelectProps } from "./components/composites/OptionSelect.js";
export {
  ChangeToggle,
  PreviewComparison,
  type PreviewComparisonProps,
} from "./components/composites/PreviewComparison.js";
export {
  SegmentedControl,
  type SegmentedControlItem,
  type SegmentedControlProps,
} from "./components/composites/SegmentedControl.js";
export {
  type StageView,
  StageViewTabs,
  type StageViewTabsProps,
} from "./components/composites/StageViewTabs.js";
export { ViewControls, type ViewControlsProps } from "./components/composites/ViewControls.js";
export {
  type WaterStatsLayerRef,
  type WaterStatsRow,
  WaterStatsSection,
  type WaterStatsSectionProps,
  type WaterStatsSummary,
} from "./components/composites/WaterStatsSection.js";
export { ZoomControls, type ZoomControlsProps } from "./components/composites/ZoomControls.js";
// forms — FieldRow (homed with the forms group; story title stays `primitives/FieldRow`)
export { FieldRow, type FieldRowProps } from "./components/forms/FieldRow.js";
// forms — the five-module cohesive unit's public surface (structure-rewire §3.5)
export {
  type FieldBaseline,
  FieldBaselineContext,
} from "./components/forms/fieldBaseline.js";
export {
  BrowserConfigArrayFieldTemplate,
  BrowserConfigFieldTemplate,
  type BrowserConfigFormContext,
  BrowserConfigObjectFieldTemplate,
  type ConfigCollapseContext,
  type StageRestoreRequest,
} from "./components/forms/rjsfTemplates.js";
export {
  CheckboxWidget,
  configWidgets,
  NumberWidget,
  SelectWidget,
  SwitchWidget,
  TagSelectWidget,
  TextareaWidget,
  TextWidget,
} from "./components/forms/rjsfWidgets.js";
export {
  SchemaConfigForm,
  type SchemaConfigFormProps,
} from "./components/forms/SchemaConfigForm.js";
export {
  type UseConfigCollapseArgs,
  useConfigCollapse,
} from "./components/forms/useConfigCollapse.js";
// layout
export { LeftDock, type LeftDockProps } from "./components/layout/LeftDock.js";
export { RightDock, type RightDockProps } from "./components/layout/RightDock.js";
// panels
export { ExplorePanel, type ExplorePanelProps } from "./components/panels/ExplorePanel.js";
export {
  GameConsole,
  type GameConsoleLiveRuntime,
  type GameConsoleProps,
} from "./components/panels/GameConsole.js";
export type { PreviewImpact } from "./components/panels/PreviewImpact.js";
export { RecipePanel, type RecipePanelProps } from "./components/panels/RecipePanel.js";
export { parseArtifactPresentation } from "./components/panels/recipe-dag/artifactPresentation.js";
export {
  PipelineStage,
  type PipelineStageProps,
  type RecipeDagLoadStatus,
} from "./components/panels/recipe-dag/PipelineStage.js";
export {
  formatMapConfigSaveDeployPhaseLabel,
  formatRunInGamePhaseLabel,
  type RunInGameRelation,
  runInGamePrimaryActionLabel,
} from "./components/panels/statusLabels.js";
// templates — canonical assemblies (the graduation target for reference
// explorations that earn reuse; operating model in README.md)
export {
  type StudioShellGeometry,
  StudioShellLayout,
  type StudioShellLayoutProps,
} from "./components/templates/StudioShellLayout.js";
// primitives — the shadcn sub-barrel (15 components + families)
export * from "./components/ui/index.js";

// lib foundation
export { LAYOUT, type LayoutConfig } from "./lib/layout.js";
export {
  type ResolvedTheme,
  resolveThemeFromDom,
  useResolvedTheme,
} from "./lib/useResolvedTheme.js";
export { cn } from "./lib/utils.js";

// public type surface (also exposed via the `./types` types-only condition)
export type * from "./types/index.js";
