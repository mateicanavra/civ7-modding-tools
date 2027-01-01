import { Gamepad2, Settings } from "lucide-react";
import React from "react";
import { cn } from "../../lib/utils.js";
import type { ThemePreference } from "../../types/index.js";
import { Badge } from "../ui/badge.js";
import { Button } from "../ui/button.js";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "../ui/dialog.js";
import { Input } from "../ui/input.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip.js";
import { AppBrand } from "./AppBrand.js";
import { OptionSelect } from "./OptionSelect.js";
import { ViewControls } from "./ViewControls.js";

/**
 * Sentinel selector value for the drifted state: the authored game setup no
 * longer equals the selected saved config's file, so the launch would be a
 * custom configuration. Not a selectable target — choosing a real config
 * re-applies that file.
 */
const CUSTOM_SETUP_VALUE = "__custom-setup__";

/**
 * The header's game-setup view-model (E4a redesign — structure-rewire §5).
 * A props-driven projection of the app's authored setup state: the app
 * container derives it (saved-config ref plus the four current select values,
 * including the difficulty game-over-player fallback) and owns every update;
 * the header only presents it and reports intents.
 */
export interface AppHeaderSetupState {
  /** Selected saved config, or null when none. displayName feeds the Re-apply affordance copy. */
  savedConfig: { id: string; displayName: string } | null;
  /** "" = unset. */
  leaderId: string;
  civilizationId: string;
  difficultyId: string;
  gameSpeedId: string;
}

export interface AppHeaderProps {
  themePreference: ThemePreference;
  onThemeCycle: () => void;
  showGrid: boolean;
  onShowGridChange: (show: boolean) => void;
  /** View-model for the Game bar + setup panel (package-owned, structural). */
  setup: AppHeaderSetupState;
  setupAction?: { kind: "clear" | "undo"; onSelect: () => void };
  setupOptions: {
    savedConfigOptions: ReadonlyArray<{ value: string; label: string }>;
    leaderOptions: ReadonlyArray<{ value: string; label: string }>;
    civilizationOptions: ReadonlyArray<{ value: string; label: string }>;
    difficultyOptions: ReadonlyArray<{ value: string; label: string }>;
    gameSpeedOptions: ReadonlyArray<{ value: string; label: string }>;
  };
  /**
   * Config precedence: true when the authored setup state no longer equals
   * the selected saved config's file-derived state (any dropdown edit, live
   * sync, or stray persisted key counts — what would launch is no longer the
   * file). The selector then shows "Custom" in warning orange; the companion
   * re-apply affordance restores the file exactly.
   */
  savedConfigModified?: boolean;
  onSavedConfigChange?: (configId: string) => void;
  /** "" = clear. */
  onLeaderChange: (value: string) => void;
  onCivilizationChange: (value: string) => void;
  startPosition?: {
    value: string;
    options: ReadonlyArray<{ value: string; label: string }>;
    onChange: (value: string) => void;
  };
  onDifficultyChange: (value: string) => void;
  onGameSpeedChange: (value: string) => void;
  gameSeed: string;
  onGameSeedChange: (text: string) => void;
  gameSeedError?: string;
  onHeaderHeightChange?: (height: number) => void;
  /**
   * The live-game command cluster (Pass-5 zoning v2: top = Game, bottom =
   * World/Map). Composed INLINE into the Game bar row, after the Config
   * cluster (selector + setup gear, Z-wave Game bar v3).
   */
  gameConsole?: React.ReactNode;
  /**
   * Placement override (positioning-as-chrome): the default absolute
   * top-docked placement is app chrome; hosts embedding the header in a
   * different layout override it here (merged via `cn`).
   */
  className?: string;
}

/**
 * Presents the Studio's top-level game setup and view controls without owning authored state.
 *
 * The host supplies the setup projection and intent callbacks; this component owns only the
 * setup disclosure and reports its measured height so the surrounding map chrome can avoid it.
 */
export const AppHeader: React.FC<AppHeaderProps> = ({
  themePreference,
  onThemeCycle,
  showGrid,
  onShowGridChange,
  setup,
  setupAction,
  setupOptions,
  savedConfigModified = false,
  onSavedConfigChange,
  onLeaderChange,
  onCivilizationChange,
  onDifficultyChange,
  onGameSpeedChange,
  startPosition,
  gameSeed,
  onGameSeedChange,
  gameSeedError,
  onHeaderHeightChange,
  gameConsole,
  className,
}) => {
  const headerRef = React.useRef<HTMLElement | null>(null);
  // Instance-scoped id: docs pages and design compositions mount multiple
  // headers — a hardcoded id would cross-wire aria-controls between them.
  const setupPanelId = React.useId();
  const gameSeedId = React.useId();
  const gameSeedErrorId = React.useId();
  const [setupOpen, setSetupOpen] = React.useState(false);
  // Token-driven chrome; theme follows the single `.dark` class. The header
  // docks float over the deck.gl map, so they ride the `popover` tier.
  const panelBg = "bg-popover/95";
  const panelBorder = "border-border";
  const textSecondary = "text-muted-foreground";
  const textMuted = "text-muted-foreground/70";
  const dividerColor = "bg-border";
  React.useEffect(() => {
    const element = headerRef.current;
    if (!element || !onHeaderHeightChange) return;
    const reportHeight = () => {
      onHeaderHeightChange(Math.ceil(element.getBoundingClientRect().height));
    };
    reportHeight();
    const resizeObserver = new ResizeObserver(reportHeight);
    resizeObserver.observe(element);
    window.addEventListener("resize", reportHeight);
    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("resize", reportHeight);
    };
  }, [onHeaderHeightChange]);
  return (
    <header
      ref={headerRef}
      className={cn(
        "absolute top-4 left-4 right-4 z-20 grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3",
        className
      )}
    >
      {/* Left: App Brand */}
      <div className="shrink-0">
        <AppBrand />
      </div>

      {/* Center: the Game bar — config selector, live command cluster, and
          the trailing game-setup disclosure. Map/world settings live in the
          footer's World/Map console. */}
      <div className="@container min-w-0 flex flex-col items-center gap-2 overflow-visible">
        <div
          className={`flex min-h-10 max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-2 px-3 py-1.5 rounded-lg border backdrop-blur-sm ${panelBg} ${panelBorder}`}
        >
          <div className="flex items-center gap-1.5">
            <Gamepad2 className={`w-4 h-4 ${textMuted}`} />
            <span className={`text-label font-semibold uppercase tracking-wider ${textSecondary}`}>
              Game
            </span>
          </div>

          <div className={`w-px h-5 shrink-0 ${dividerColor}`} />

          <div className="flex items-center gap-2">
            {onSavedConfigChange && (
              <>
                <span
                  className={`text-label font-medium uppercase tracking-wider shrink-0 ${textMuted}`}
                >
                  Config
                </span>
                {/* Config-precedence display: while the setup state matches the
                selected file the selector names it; once it drifts the
                selector itself says "Custom" (the launch is no longer the
                file). Picking the config again re-applies the file exactly. */}
                <OptionSelect
                  value={savedConfigModified ? CUSTOM_SETUP_VALUE : (setup.savedConfig?.id ?? "")}
                  onValueChange={(value) => {
                    if (value !== CUSTOM_SETUP_VALUE) onSavedConfigChange(value);
                  }}
                  options={
                    savedConfigModified
                      ? [
                          { value: CUSTOM_SETUP_VALUE, label: "Custom" },
                          ...setupOptions.savedConfigOptions,
                        ]
                      : setupOptions.savedConfigOptions
                  }
                  ariaLabel="Saved config"
                  className={`w-44 max-w-[34vw] ${savedConfigModified ? "border-warning text-warning ring-1 ring-warning/40" : ""}`}
                />
                {savedConfigModified && setup.savedConfig ? (
                  <Badge
                    asChild
                    variant="warning"
                    className="shrink-0 cursor-pointer transition-colors hover:bg-warning/10"
                  >
                    <button
                      type="button"
                      onClick={() => onSavedConfigChange(setup.savedConfig!.id)}
                      aria-label={`Game setup is Custom (drifted from ${setup.savedConfig.displayName}) — click to re-apply the saved config`}
                      title={`Game setup is Custom (drifted from ${setup.savedConfig.displayName}) — click to re-apply the saved config`}
                    >
                      Re-apply
                    </button>
                  </Badge>
                ) : null}
              </>
            )}
            {/* Game-setup disclosure: the gear rides the config cluster (the
                setup it opens is what drifts a saved config), icon-only per
                the console contract. */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  aria-expanded={setupOpen}
                  aria-controls={setupPanelId}
                  aria-label="Game setup"
                  aria-describedby={gameSeedError && !setupOpen ? gameSeedErrorId : undefined}
                  title="Game setup"
                  onClick={() => setSetupOpen((open) => !open)}
                  className={`shrink-0 ${setupOpen ? "ring-1 ring-ring border-primary text-primary" : ""}`}
                >
                  <Settings className="w-3.5 h-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Game setup</TooltipContent>
            </Tooltip>
          </div>

          {gameConsole ? (
            <>
              <div className={`w-px h-5 shrink-0 ${dividerColor}`} />
              {gameConsole}
            </>
          ) : null}
        </div>

        {setupOpen ? (
          <div
            id={setupPanelId}
            className={`flex min-h-10 max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-2 px-3 py-1.5 rounded-lg border backdrop-blur-sm ${panelBg} ${panelBorder}`}
          >
            <div className="flex items-center gap-2">
              <label
                htmlFor={gameSeedId}
                className={`text-label font-medium uppercase tracking-wider shrink-0 ${textMuted}`}
              >
                Game seed
              </label>
              <Input
                id={gameSeedId}
                type="text"
                autoComplete="off"
                spellCheck={false}
                className="w-28 font-mono aria-invalid:border-destructive"
                value={gameSeed}
                onChange={(event) => onGameSeedChange(event.target.value)}
                aria-invalid={Boolean(gameSeedError)}
                aria-describedby={gameSeedError ? gameSeedErrorId : undefined}
              />
            </div>

            <div className={`w-px h-5 shrink-0 ${dividerColor}`} />

            <div className="flex items-center gap-2">
              <span
                className={`text-label font-medium uppercase tracking-wider shrink-0 ${textMuted}`}
              >
                Leader
              </span>
              <OptionSelect
                value={setup.leaderId}
                onValueChange={(value) => onLeaderChange(value)}
                options={setupOptions.leaderOptions}
                ariaLabel="Leader"
                className="w-32"
              />
            </div>

            <div className={`w-px h-5 shrink-0 ${dividerColor}`} />

            <div className="flex items-center gap-2">
              <span
                className={`text-label font-medium uppercase tracking-wider shrink-0 ${textMuted}`}
              >
                Civ
              </span>
              <OptionSelect
                value={setup.civilizationId}
                onValueChange={(value) => onCivilizationChange(value)}
                options={setupOptions.civilizationOptions}
                ariaLabel="Civilization"
                className="w-32"
              />
            </div>

            <div className={`w-px h-5 shrink-0 ${dividerColor}`} />

            <div className="flex items-center gap-2">
              <span
                className={`text-label font-medium uppercase tracking-wider shrink-0 ${textMuted}`}
              >
                Difficulty
              </span>
              <OptionSelect
                value={setup.difficultyId}
                onValueChange={(value) => onDifficultyChange(value)}
                options={setupOptions.difficultyOptions}
                ariaLabel="Difficulty"
                className="w-28"
              />
            </div>

            <div className={`w-px h-5 shrink-0 ${dividerColor}`} />

            <div className="flex items-center gap-2">
              <span
                className={`text-label font-medium uppercase tracking-wider shrink-0 ${textMuted}`}
              >
                Speed
              </span>
              <OptionSelect
                value={setup.gameSpeedId}
                onValueChange={(value) => onGameSpeedChange(value)}
                options={setupOptions.gameSpeedOptions}
                ariaLabel="Game speed"
                className="w-28"
              />
            </div>

            {startPosition ? (
              <div className="flex items-center gap-2">
                <span
                  className={`text-label font-medium uppercase tracking-wider shrink-0 ${textMuted}`}
                >
                  Starts
                </span>
                <OptionSelect
                  value={startPosition.value}
                  onValueChange={startPosition.onChange}
                  options={startPosition.options}
                  ariaLabel="Start position"
                  className="w-32"
                />
              </div>
            ) : null}

            {setupAction && <SetupOptionsButton action={setupAction} />}
          </div>
        ) : null}
        {gameSeedError ? (
          <p
            id={gameSeedErrorId}
            role="alert"
            className="max-w-full rounded-lg border border-border bg-popover px-3 py-1.5 text-data text-popover-foreground"
          >
            {setupOpen ? gameSeedError : "Fix the game seed in Game setup to preview."}
          </p>
        ) : null}
      </div>

      {/* Right: View Controls */}
      <div className="shrink-0">
        <ViewControls
          themePreference={themePreference}
          onThemeCycle={onThemeCycle}
          showGrid={showGrid}
          onShowGridChange={onShowGridChange}
        />
      </div>
    </header>
  );
};

// Keep the same focus target across Clear and Undo. Confirm only the draft the player reviewed.
function SetupOptionsButton({ action }: { action: NonNullable<AppHeaderProps["setupAction"]> }) {
  const button = React.useRef<HTMLButtonElement>(null);
  const [pending, setPending] = React.useState<AppHeaderProps["setupAction"]>();
  const clear = action.kind === "clear";
  return (
    <Dialog
      open={Boolean(pending)}
      onOpenChange={(open) => {
        if (!open) setPending(undefined);
      }}
    >
      <Button
        ref={button}
        type="button"
        size="sm"
        variant="outline"
        aria-haspopup={clear ? "dialog" : undefined}
        onClick={clear ? () => setPending(action) : action.onSelect}
      >
        {clear ? "Clear options…" : "Undo clear"}
      </Button>
      <DialogContent
        className="max-w-sm"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          button.current?.focus();
        }}
      >
        <DialogTitle>Clear game setup options?</DialogTitle>
        <DialogDescription>
          This removes the saved config selection, map script, and all game, map and player
          overrides from this draft. Both seeds, World settings, your map recipe and saved files
          stay unchanged.
        </DialogDescription>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" size="sm" variant="outline">
              Cancel
            </Button>
          </DialogClose>
          <DialogClose asChild>
            <Button type="button" size="sm" onClick={pending?.onSelect}>
              Clear options
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
