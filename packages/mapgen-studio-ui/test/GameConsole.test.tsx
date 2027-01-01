// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GameConsole, type GameConsoleProps } from "../src/components/panels/GameConsole.js";
import { TooltipProvider } from "../src/components/ui/tooltip.js";

// The game console owns all live-Civ7 markup (Pass-5 toolbar-architecture-v2
// spec: it renders as the command cluster inside the header's Game bar; the
// Z-wave folded the status pills into ONE chip + the status hang-off panel).
// These scenarios moved here from AppFooter.test.tsx when the console left
// the footer. Expanded-status pins render with `defaultStatusOpen` because
// a test render cannot click the chip open.
//
// Harness note (E3 Popover rebuild): the hang-off is a Radix Popover whose
// content PORTALS to document.body — `renderToStaticMarkup` omits portals, so
// these pins render through testing-library/jsdom and assert against the full
// document body markup instead.

// Radix Popper measures its anchor via ResizeObserver, which jsdom lacks.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= ResizeObserverStub;

afterEach(cleanup);

function renderConsole(overrides: Partial<GameConsoleProps> = {}) {
  cleanup();
  render(
    <TooltipProvider>
      <GameConsole
        operationControlsDisabled={false}
        isRunInGameRunning={false}
        onRunInGame={vi.fn()}
        liveRuntime={{ status: "ok" }}
        defaultStatusOpen
        {...overrides}
      />
    </TooltipProvider>
  );
  return document.body.innerHTML;
}

type RunDisplay = NonNullable<GameConsoleProps["runInGameStatus"]>;

function renderWithStatus(
  status: RunDisplay,
  relation: "current" | "stale" | "unknown" = "unknown"
) {
  return renderConsole({
    isRunInGameRunning: !["uncertain", "failed", "cancelled"].includes(status.phase),
    runInGameStatus: status,
    runInGameCurrentRelation: relation,
    onCopyRunInGameDiagnostics: vi.fn(),
  });
}

type PrivateRunStatusLeakSentinel = Readonly<{
  command: string;
  rawOutput: string;
  stack: string;
  workspaceRoot: string;
  materialization: {
    generatedModRoot: string;
    sourcePath: string;
  };
  attribution: {
    sourceDeploymentPath: string;
  };
  diagnostics: {
    sections: {
      deployment: string;
    };
  };
}>;

function terminalStatusWithPrivateSentinels(
  terminalStatus: "failed" | "cancelled"
): RunDisplay & PrivateRunStatusLeakSentinel {
  const privateSentinels = {
    command: "runInGame.start --source /private-sentinel/user/source.config.json",
    rawOutput: "Traceback: setup cannot see /tmp/private-deploy/Swooper.lua",
    stack: "Error: hidden\n    at internal (/private/workspace/run.ts:12:3)",
    workspaceRoot: "/private-sentinel/user/run-workspace",
    materialization: {
      generatedModRoot: "/private-sentinel/user/generated-mod",
      sourcePath: "packages/swooper-physics/src/maps/configs/private.config.json",
    },
    attribution: {
      sourceDeploymentPath: "/private-sentinel/user/Civ7/Mods/Swooper.lua",
    },
    diagnostics: {
      sections: {
        deployment: "Private diagnostics section must not render",
      },
    },
  } satisfies PrivateRunStatusLeakSentinel;
  const common = {
    requestId: `studio-run-in-game-${terminalStatus}-public`,
    diagnosticsId: `run-diagnostics-${terminalStatus}-public`,
    canRetry: false,
    ...privateSentinels,
  };

  if (terminalStatus === "failed") {
    return {
      ...common,
      phase: "failed",

      safeFailureCategory: "runtime-observation",
    } satisfies RunDisplay & PrivateRunStatusLeakSentinel;
  }
  return {
    ...common,
    phase: "cancelled",

    safeFailureCategory: "operation-cancelled",
  } satisfies RunDisplay & PrivateRunStatusLeakSentinel;
}

describe("GameConsole Run in Game status", () => {
  it("keeps prior diagnostics without offering a launch or retry while connected", () => {
    const copy = vi.fn();
    renderConsole({
      onRunInGame: undefined,
      isWatching: true,
      liveRuntime: { status: "ok", turn: 42, autoplayActive: false },
      runInGameStatus: {
        phase: "failed",
        requestId: "previous-run",
        diagnosticsId: "previous-diagnostics",
        safeFailureCategory: "runtime-observation",
        canRetry: true,
      },
      onCopyRunInGameDiagnostics: copy,
    });

    expect(screen.getByRole("button", { name: "Stop watching Civ VII" })).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: /^(Play|Retry Run|Run Current|Run in Game)\b/ })
    ).toBeNull();
    expect(screen.queryByText("Play")).toBeNull();
    expect(screen.queryByRole("region", { name: "Current draft" })).toBeNull();
    expect(screen.getByText("Unavailable")).toBeTruthy();
    expect(screen.getByText("previous-run")).toBeTruthy();
    expect(screen.getByText("runtime-observation")).toBeTruthy();
    const disclosure = screen.getByText("History and diagnostics");
    expect(disclosure.closest("details")?.open).toBe(false);
    fireEvent.click(disclosure);
    expect(disclosure.closest("details")?.open).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Copy Run in Game diagnostics" }));
    expect(copy).toHaveBeenCalledOnce();
  });

  it("offers one Play action before opening status and keeps observation independent", () => {
    const onStart = vi.fn();
    const onToggleLive = vi.fn();
    renderConsole({
      liveRuntime: undefined,
      defaultStatusOpen: false,
      isWatching: false,
      onToggleLive,
      draftReview: { editing: "Map seed 44", attempts: [], onStart },
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(onStart).toHaveBeenCalledOnce();
    expect(onToggleLive).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Expanded game status" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Play" })).toHaveLength(1);
  });

  it("keeps a pending draft checkable during shared activity without offering replay", () => {
    const onStart = vi.fn();
    const onCheck = vi.fn();
    renderConsole({
      operationControlsDisabled: true,
      runInGameStatus: { phase: "failed", requestId: "other", canRetry: true },
      draftReview: {
        editing: "Game seed 789",
        onStart,
        attempts: [
          {
            original: true,
            requestId: "original",
            inputs: "Game seed 123",
            comparison: "different",
            message: "Checking start",
            review: "pending",
            onCheck,
          },
        ],
      },
    });
    expect(screen.queryByRole("button", { name: /Retry Run/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Cancel start" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(onStart).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Check original attempt" }));
    expect(onCheck).toHaveBeenCalledOnce();
  });

  it.each([
    ["matches", "Matches the current draft."],
    ["different", "Differs from the current draft."],
    ["invalid", "Cannot compare while the draft has invalid inputs."],
  ] as const)(
    "shows %s against the editable draft independently of shared activity",
    (comparison, copy) => {
      renderConsole({
        onRunInGame: undefined,
        runInGameCurrentRelation: "stale",
        runInGameStatus: { phase: "uncertain", requestId: "shared", canRetry: false },
        draftReview: {
          editing: "Map seed 123 · Game seed -456",
          attempts: [
            {
              requestId: "submitted",
              original: true,
              inputs: "Map seed 123 · Game seed -456",
              comparison,
              message: "Check this attempt for its outcome.",
              review: "pending",
            },
          ],
        },
      });
      const original = screen.getByRole("region", { name: "Previous attempt" });
      expect(original.textContent).toContain(copy);
      expect(screen.queryByText("Draft edited")).toBeNull();
      expect(screen.getByText("shared")).toBeTruthy();
    }
  );

  it.each([0, 41])("keeps recovery without offering Start on turn %i", (turn) => {
    const onCheck = vi.fn();
    const onStart = vi.fn();
    renderConsole({
      liveRuntime: { status: "ok", turn },
      draftReview: {
        editing: "Game seed 789",
        onStart,
        attempts: [
          {
            requestId: "earlier-start",
            original: true,
            inputs: "Game seed 123",
            comparison: "different",
            message: "The game acknowledged Start. The loaded map is unverified.",
            review: "acknowledged",
            onCheck,
          },
        ],
      },
    });
    const draft = screen.getByRole("region", { name: "Current draft" });
    expect(draft.textContent).toContain("Draft changed since Start was acknowledged.");
    expect(draft.textContent).toContain("Keep editing here. Use Run to preview your changes.");
    expect(draft.textContent).toContain("To start a new game, return to Civ’s main menu first.");
    expect(draft.textContent).not.toContain("Game seed");
    expect(screen.queryByText("Play")).toBeNull();
    expect(screen.getByLabelText("Expanded game status").textContent).toContain(`Turn ${turn}`);
    expect(screen.getByText("Map unverified")).toBeTruthy();
    const history = screen.getByText("History and diagnostics");
    const details = history.closest("details");
    expect(details?.open).toBe(false);
    expect(screen.getByText("Check original attempt").closest("details")).toBe(details);
    fireEvent.click(history);
    expect(onCheck).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Check original attempt" }));
    expect(onCheck).toHaveBeenCalledOnce();
    expect(onStart).not.toHaveBeenCalled();
  });

  it("wires the rendered Play control to the Run in Game callback", () => {
    const onRunInGame = vi.fn();
    render(
      <TooltipProvider>
        <GameConsole
          operationControlsDisabled={false}
          isRunInGameRunning={false}
          onRunInGame={onRunInGame}
          liveRuntime={{ status: "ok" }}
        />
      </TooltipProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: /Launches the current config in Civ7/i }));

    expect(onRunInGame).toHaveBeenCalledTimes(1);
  });

  it("disables Run in Game while the current config is invalid", () => {
    const onRunInGame = vi.fn();
    renderConsole({
      onRunInGame,
      runInGameDisabled: true,
      runInGameDisabledReason: "Correct the current config before running in game.",
    });

    const play = screen.getByRole("button", {
      name: /Correct the current config before running in game/i,
    });
    expect(play).toHaveProperty("disabled", true);
    fireEvent.click(play);
    expect(onRunInGame).not.toHaveBeenCalled();
  });

  it("renders the active Run in Game phase with its diagnostics affordance", () => {
    const html = renderWithStatus({
      requestId: "studio-run-in-game-test",
      phase: "observing-runtime",

      diagnosticsId: "run-diagnostics-studio-run-in-game-test",
      canRetry: false,
    });

    expect(html).toContain("Observing Runtime");
    expect(html).toContain("studio-run-in-game-test");
    expect(html).toContain("Copy Run in Game diagnostics");
    expect(html).toContain("run-diagnostics-studio-run-in-game-test");
  });

  it("renders diagnostics and retry run affordances for failed operations", () => {
    const html = renderWithStatus({
      requestId: "studio-run-in-game-failed",
      phase: "failed",

      safeFailureCategory: "runtime-observation",
      diagnosticsId: "run-diagnostics-studio-run-in-game-failed",
      canRetry: true,
    });

    expect(html).not.toContain("Refresh Run in Game status");
    expect(html).toContain("Retry Run");
    expect(html).toContain("runtime-observation");
    expect(html).not.toContain("setup cannot see");
  });

  it("disables replay when a post-mutation failure admits observation only", () => {
    const onRunInGame = vi.fn();
    renderConsole({
      onRunInGame,
      runInGameCurrentRelation: "current",
      runInGameStatus: {
        requestId: "studio-run-in-game-no-repeat",
        phase: "failed",

        safeFailureCategory: "runtime-observation",
        canRetry: false,
      },
    });

    const play = screen.getByRole("button", { name: /Run Unavailable/i });
    expect(play).toHaveProperty("disabled", true);
    fireEvent.click(play);
    expect(onRunInGame).not.toHaveBeenCalled();
  });

  it.each(["failed", "cancelled"] as const)(
    "keeps %s terminal public copy safe and action-neutral in the status panel",
    (terminalStatus) => {
      const safeFailureCategory =
        terminalStatus === "failed" ? "runtime-observation" : "operation-cancelled";
      const statusWithPrivateSentinels = terminalStatusWithPrivateSentinels(terminalStatus);
      const html = renderWithStatus(statusWithPrivateSentinels);

      expect(html).toContain(terminalStatus === "failed" ? "Failed" : "Cancelled");
      expect(html).toContain(`studio-run-in-game-${terminalStatus}-public`);
      expect(html).toContain(safeFailureCategory);
      expect(html).toContain(`run-diagnostics-${terminalStatus}-public`);

      const statusPanel = document.querySelector<HTMLElement>(
        '[aria-label="Expanded game status"]'
      );
      expect(statusPanel).not.toBeNull();
      const statusPanelText = statusPanel?.textContent ?? "";
      expect(statusPanelText).not.toContain("Retry Run");
      expect(statusPanelText).not.toContain("Run Current");
      expect(statusPanelText).not.toContain("Restart Civ");
      expect(statusPanelText).not.toContain("Playing");
      expect(statusPanelText).not.toContain("Starting Game");

      for (const unsafeCopy of [
        "runInGame.start",
        "/private-sentinel/user",
        "/tmp/private-deploy",
        "/private/workspace",
        "packages/swooper-physics/src/maps/configs/private.config.json",
        "Swooper.lua",
        "Traceback",
        "Error: hidden",
        "Private diagnostics section must not render",
        "sourceDeploymentPath",
        "generatedModRoot",
      ]) {
        expect(html).not.toContain(unsafeCopy);
      }
    }
  );

  it("keeps restart-Civ recovery off the primary Run in Game action", () => {
    const html = renderWithStatus(
      {
        requestId: "studio-run-in-game-restart-needed",
        phase: "failed",

        safeFailureCategory: "runtime-control",
        canRetry: true,
      },
      "current"
    );

    expect(html).toContain("Retry Run");
    expect(html).not.toContain("Restart Civ &amp; Run");
  });

  it("does not carry restart-Civ recovery onto stale authored Studio state", () => {
    const html = renderWithStatus(
      {
        requestId: "studio-run-in-game-stale-restart-needed",
        phase: "failed",

        safeFailureCategory: "runtime-control",
        canRetry: true,
      },
      "stale"
    );

    expect(html).toContain("Run Current");
    expect(html).not.toContain("Restart Civ &amp; Run");
  });

  it("keeps map script fatal recovery on retry instead of process restart", () => {
    const html = renderWithStatus(
      {
        requestId: "studio-run-in-game-map-script-failed",
        phase: "failed",

        safeFailureCategory: "runtime-observation",
        canRetry: true,
      },
      "current"
    );

    expect(html).toContain("Retry Run");
    expect(html).not.toContain("Restart Civ &amp; Run");
    expect(html).toContain("runtime-observation");
    expect(html).not.toContain("Dismiss the Civ fatal notification");
  });

  it("marks a previous operation stale when the authored Studio state has changed", () => {
    const html = renderWithStatus(
      {
        requestId: "studio-run-in-game-sent",
        phase: "uncertain",
        safeFailureCategory: "attribution",
        canRetry: false,
      },
      "stale"
    );

    expect(html).toContain("Draft edited");
    expect(html).toContain("Studio state: Draft edited");
    expect(html).toContain("Run outcome uncertain");
    expect(html).not.toContain("Run Current");
    expect(html).not.toContain("Playing...");
    const runDot = screen.getByText("Run outcome uncertain").previousElementSibling;
    expect(runDot?.classList.contains("bg-warning")).toBe(true);
  });
});

describe("GameConsole live runtime and save/deploy", () => {
  const bindingNote = "Studio can see the game but can’t verify which map was loaded.";

  it("keeps an uncertain Run separate from a live turn", () => {
    const liveRuntime = { status: "ok" as const, turn: 41 };
    renderConsole({
      liveRuntime,
      onRunInGame: undefined,
      runInGameCurrentRelation: "current",
      runInGameStatus: {
        phase: "uncertain",
        requestId: "old-run",
        safeFailureCategory: "attribution",
        canRetry: false,
      },
    });
    const chip = screen.getByRole("button", { name: /Live: Turn 41/ });
    expect(chip.getAttribute("aria-label")).toContain(bindingNote);
    expect(chip.getAttribute("aria-label")).not.toContain("Current");
    expect(screen.getByText("Map unverified")).toBeTruthy();
    expect(screen.getByText("Draft unchanged")).toBeTruthy();
    expect(screen.getByText("old-run")).toBeTruthy();
    expect(screen.getByText("Run outcome uncertain")).toBeTruthy();
    expect(screen.queryByText("attribution")).toBeNull();
    expect(screen.queryByText("Complete")).toBeNull();
    expect(screen.queryByText("Apply to Studio")).toBeNull();
  });

  it("shows and announces a changed game on the same turn without inventing a seed", () => {
    const html = renderConsole({
      liveRuntime: { status: "ok", turn: 41, changeNotice: "Game view changed" },
    });
    const label = "Game view changed · Turn 41";
    const chip = screen.getByRole("button", { name: /Live: Game view changed/ });
    expect(chip.textContent).toContain(label);
    expect(chip.getAttribute("aria-label")).toContain(bindingNote);
    expect(screen.getByLabelText("Expanded game status").textContent).toContain(label);
    expect(screen.getByText("Map unverified")).toBeTruthy();
    expect(document.querySelector('[aria-live="polite"]')?.textContent).toBe(label);
    expect(html).not.toContain("Seed ?");
  });

  it("keeps the Save phase in the chip and the request ID inside history", () => {
    const html = renderConsole({
      operationControlsDisabled: true,
      operationBusyLabel: "Game controls are paused while Save & Deploy is running.",
      saveDeployStatus: {
        active: true,
        requestId: "studio-save-deploy-test",
        phase: "deploying",
      },
    });

    expect(html).toContain("Save/Deploy: Deploying");
    const chip = screen.getByRole("button", { name: /Save\/Deploy: Deploying/ });
    expect(chip.getAttribute("aria-label")).not.toContain("studio-save-deploy-test");
    const summary = screen.getByText("History and diagnostics");
    expect(summary.closest("details")?.open).toBe(false);
    fireEvent.click(summary);
    expect(summary.closest("details")?.textContent).toContain("studio-save-deploy-test");
    expect(html).toContain("Game controls are paused while Save &amp; Deploy is running.");
    expect(html).toContain("Busy");
    expect(html).toContain("disabled");
  });

  it("opens a review without starting and requires a separate decision", () => {
    const check = vi.fn();
    const start = vi.fn();
    renderConsole({
      defaultStatusOpen: false,
      liveRuntime: { status: "ok", autoplayActive: false },
      onToggleAutoplay: check,
    });
    fireEvent.click(screen.getByRole("button", { name: "Review autoplay start" }));
    expect(check).toHaveBeenCalledTimes(1);
    expect(start).not.toHaveBeenCalled();
    renderConsole({
      defaultStatusOpen: false,
      liveRuntime: { status: "ok", autoplayActive: false },
      autoplayReview: {
        message: "Previous start A was uncertain.",
        onCheck: check,
        onDismiss: vi.fn(),
        onStart: start,
      },
    });
    expect(screen.getByText("Previous start A was uncertain.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Check autoplay start" }));
    expect(start).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Start new autoplay" }));
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("renders a Civ7 autoplay review button from live runtime status", () => {
    const html = renderConsole({
      liveRuntime: { status: "ok", autoplayActive: false },
      onToggleAutoplay: vi.fn(),
    });

    expect(html).toContain("Review autoplay start");
  });

  it("renders a Civ7 autoplay stop button when autoplay is active", () => {
    const html = renderConsole({
      liveRuntime: { status: "ok", autoplayActive: true },
      onToggleAutoplay: vi.fn(),
    });

    expect(html).toContain("Stop Civ7 autoplay");
    expect(html).toContain("Auto");
  });

  it("offers explicit live demand and permits disconnection during other operations", () => {
    expect(renderConsole({ onToggleLive: vi.fn() })).toContain("Watch Civ VII");
    const html = renderConsole({
      onToggleLive: vi.fn(),
      isWatching: true,
      operationControlsDisabled: true,
    });
    expect(html).toContain("Stop watching Civ VII");
    expect(html).toContain('aria-pressed="true"');
    expect(html).not.toContain("Explore");
  });

  it("keeps diagnostics usable without authorizing replay after a draft edit", () => {
    const launch = vi.fn();
    const copy = vi.fn();
    renderConsole({
      onRunInGame: launch,
      onCopyRunInGameDiagnostics: copy,
      runInGameStatus: { phase: "uncertain", requestId: "unknown", canRetry: false },
      runInGameCurrentRelation: "stale",
    });
    const play = screen.getByRole("button", { name: /^Run outcome uncertain/ });
    expect(play).toHaveProperty("disabled", true);
    fireEvent.click(play);
    expect(launch).not.toHaveBeenCalled();
    const disclosure = screen.getByText("History and diagnostics");
    expect(disclosure.closest("details")?.open).toBe(false);
    fireEvent.click(disclosure);
    expect(disclosure.closest("details")?.open).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Copy Run in Game diagnostics" }));
    expect(copy).toHaveBeenCalledOnce();
  });

  it("shows the shared busy reason on disabled Autoplay controls", () => {
    const html = renderConsole({
      liveRuntime: { status: "ok" },
      onToggleAutoplay: vi.fn(),
      onToggleLive: vi.fn(),
      operationControlsDisabled: true,
      operationBusyLabel: "Game controls are paused while Run in Game is running.",
    });

    expect(html).toContain("Game controls are paused while Run in Game is running.");
    expect(html).toContain("Busy");
  });

  it("shows Civ settings from an earlier turn and requires explicit read and copy", () => {
    const onRead = vi.fn();
    const onCopy = vi.fn();
    const onAdopt = vi.fn();
    const html = renderConsole({
      liveRuntime: { status: "ok", turn: 12 },
      reportedSeeds: {
        reading: false,
        unavailable: false,
        onRead,
        pair: {
          mapSeed: 0,
          gameSeed: -27,
          turn: 11,
          observedAt: "2026-12-31T18:00:00Z",
          onCopy,
          onAdopt,
        },
      },
    });
    expect(screen.getByText("Map unverified")).toBeTruthy();
    expect(screen.getByText(/Civ settings · Turn 11/)).toBeTruthy();
    expect(html).toContain("Map seed 0");
    expect(html).toContain("Game seed -27");
    expect(html).not.toContain("Apply to Studio");
    expect(onRead).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Copy Civ seeds" }));
    expect(onCopy).toHaveBeenCalledOnce();
    expect(onAdopt).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Use both seeds" }));
    expect(onAdopt).toHaveBeenCalledOnce();
    expect(onRead).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Read Civ seeds" }));
    expect(onRead).toHaveBeenCalledOnce();
    expect(
      screen.getByRole("button", { name: /Live: Turn 12/ }).getAttribute("aria-label")
    ).not.toContain("seed");
  });
});

describe("GameConsole combined status chip + hang-off (Z-wave)", () => {
  it("keeps the hang-off closed by default: secondary affordances stay off the bar", () => {
    const html = renderConsole({
      defaultStatusOpen: false,
      runInGameStatus: {
        requestId: "studio-run-in-game-closed",
        phase: "uncertain",
        safeFailureCategory: "attribution",
        canRetry: false,
      },
      onCopyRunInGameDiagnostics: vi.fn(),
    });

    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("Copy Run in Game diagnostics");
    // The chip's title still aggregates the merged status for hover/AT.
    expect(html).toContain("studio-run-in-game-closed");
  });

  it("renders the labeled Play CTA, swapping to Playing... while a run is in flight", () => {
    const idle = renderConsole({ defaultStatusOpen: false });
    expect(idle).toContain(">Play<");

    const running = renderConsole({
      defaultStatusOpen: false,
      isRunInGameRunning: true,
      runInGameStatus: {
        requestId: "studio-run-in-game-running",
        phase: "deploying",

        canRetry: false,
      },
    });
    expect(running).toContain("Playing...");
    // Activity narration: the chip text carries the in-flight phase.
    expect(running).toContain(">Deploying<");
  });

  it("wires the chip's aria-controls to the open status panel's id (Radix owns the id)", () => {
    // Regression (E3 review fold): the panel used to carry a custom
    // id="game-status-panel", but Radix Popover renders its own contentId
    // BEFORE spreading user props — so the custom id overrode the generated
    // one while the trigger's aria-controls still pointed at Radix's id,
    // dangling at an element that no longer existed. Letting Radix own the
    // id keeps the trigger↔content linkage intact.
    renderConsole({
      runInGameStatus: {
        requestId: "studio-run-in-game-aria",
        phase: "cancelled",
        safeFailureCategory: "operation-cancelled",
        canRetry: false,
      },
      onCopyRunInGameDiagnostics: vi.fn(),
    });

    const trigger = document.querySelector<HTMLElement>("[aria-controls][aria-expanded]");
    expect(trigger).not.toBeNull();
    const panel = document.querySelector<HTMLElement>('[aria-label="Expanded game status"]');
    expect(panel).not.toBeNull();

    const controls = trigger?.getAttribute("aria-controls");
    expect(controls).toBeTruthy();
    // The linkage must resolve: aria-controls names the rendered panel's id.
    expect(panel?.id).toBe(controls);
    // And Radix — not a hand-authored constant — owns that id.
    expect(panel?.id).not.toBe("game-status-panel");
  });

  it("folds operation failures into the chip's single status dot", () => {
    // Hang-off closed: the only status dot in the markup is the chip's.
    const html = renderConsole({
      defaultStatusOpen: false,
      runInGameStatus: {
        requestId: "studio-run-in-game-folded",
        phase: "failed",

        safeFailureCategory: "deployment",
        canRetry: true,
      },
    });

    expect(html).toContain("bg-destructive");
  });
});
