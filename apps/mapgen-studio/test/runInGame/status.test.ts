import { formatRunInGamePhaseLabel, runInGamePrimaryActionLabel } from "@civ7/mapgen-studio-ui";
import { describe, expect, it } from "vitest";
import { type RunInGameOperationStatus, runDisplay } from "@/features/runInGame/status";
import { uncertainRun } from "./fixtures";

describe("Run in Game status helpers", () => {
  it("keeps an uncertain launch status-only even after a draft edit", () => {
    const display = runDisplay(uncertainRun("sent"));
    expect(display).toEqual({
      requestId: "sent",
      diagnosticsId: "details-sent",
      phase: "uncertain",
      safeFailureCategory: "attribution",
      canRetry: false,
    });
    expect(runInGamePrimaryActionLabel(display, "current")).toBe("Run outcome uncertain");
    expect(runInGamePrimaryActionLabel(display, "stale")).toBe("Run outcome uncertain");
  });

  it("only reports acknowledgement from this receipt, independent of category", () => {
    const receipt = uncertainRun("shared");
    expect(runDisplay(receipt)?.hostMessage).toBeUndefined();
    expect(runDisplay({ ...receipt, host: "unknown" })?.hostMessage).toBe(
      "The game may have started."
    );
    expect(runDisplay({ ...receipt, host: "withheld" })?.hostMessage).toBeUndefined();
    expect(
      runDisplay({ ...receipt, host: "returned-true", safeFailureCategory: "runtime-observation" })
        ?.hostMessage
    ).toBe("The game acknowledged Start. The loaded map is unverified.");
  });

  it("formats compact phase labels for the Game bar", () => {
    expect(formatRunInGamePhaseLabel("starting-game")).toBe("Starting Game");
    expect(formatRunInGamePhaseLabel("observing-runtime")).toBe("Observing Runtime");
  });

  it("requires an explicit retry offer for a failed Run on the same draft", () => {
    const status: RunInGameOperationStatus = {
      requestId: "studio-run-in-game-reload",
      diagnosticsId: "details",
      phase: "failed",
      status: "failed",
      safeFailureCategory: "runtime-control",
      recoveryActions: ["copy-diagnostics"],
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
