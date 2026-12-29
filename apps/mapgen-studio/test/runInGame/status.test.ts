// The formatters/predicate moved to the package with the B5 statusLabels
// split; their pins stay here (this suite covers the whole run-in-game status
// vocabulary the app consumes) and exercise the package's public surface.
import { formatRunInGamePhaseLabel, runInGamePrimaryActionLabel } from "@swooper/mapgen-studio-ui";
import { describe, expect, it } from "vitest";
import type { RunInGameOperationStatus } from "@/features/runInGame/status";
import {
  isRunInGameTerminalPhase,
  kindForRunInGamePhase,
  runDisplay,
} from "@/features/runInGame/status";

describe("Run in Game status helpers", () => {
  it("classifies running and terminal phases", () => {
    expect(kindForRunInGamePhase("starting-game")).toBe("running");
    expect(kindForRunInGamePhase("completed")).toBe("completed");
    expect(isRunInGameTerminalPhase("observing-runtime")).toBe(false);
    expect(isRunInGameTerminalPhase("failed")).toBe(true);
  });

  it("formats compact phase labels for footer controls", () => {
    expect(formatRunInGamePhaseLabel("starting-game")).toBe("Starting Game");
    expect(formatRunInGamePhaseLabel("observing-runtime")).toBe("Observing Runtime");
  });

  it("keeps status recovery as a diagnostic suggestion, not the Play action", () => {
    const status: RunInGameOperationStatus = {
      requestId: "studio-run-in-game-reload",
      diagnosticsId: "details",
      phase: "failed",
      status: "failed",
      safeFailureCategory: "runtime-control",
      recoveryActions: ["retry-status", "copy-diagnostics"],
    };

    const withPrivateData = { ...status, privateDetails: "not for rendering" };
    expect(runDisplay(withPrivateData)).toStrictEqual({
      requestId: status.requestId,
      phase: "failed",
      safeFailureCategory: "runtime-control",
      diagnosticsId: "details",
      canRetry: false,
    });
    expect(runInGamePrimaryActionLabel(runDisplay(status), "current")).toBe("Run Unavailable");
    expect(runInGamePrimaryActionLabel(runDisplay(status), "stale")).toBe("Run Current");
    expect(
      runInGamePrimaryActionLabel(
        runDisplay({
          ...status,
          safeFailureCategory: "request-validation",
          recoveryActions: ["retry-run"],
        }),
        "current"
      )
    ).toBe("Retry Run");
    expect(
      runInGamePrimaryActionLabel(
        runDisplay({
          ...status,
          safeFailureCategory: "request-validation",
          recoveryActions: ["retry-run"],
        }),
        "stale"
      )
    ).toBe("Run Current");
  });
});
