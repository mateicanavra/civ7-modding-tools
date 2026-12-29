import { formatMapConfigSaveDeployPhaseLabel } from "@swooper/mapgen-studio-ui";
import { describe, expect, it } from "vitest";
import {
  isSaveDeployTerminal,
  saveDeployFailureMessage,
  saveDisplay,
} from "@/features/mapConfigSave/status";
import { completeStatus, failedStatus, runningStatus } from "./fixtures";

describe("Save progress in the Game bar", () => {
  it("distinguishes local submission, daemon admission and a deployed config", () => {
    expect(saveDisplay(null)).toBeNull();
    expect(saveDisplay(null, "A")).toEqual({ requestId: "A", phase: "submitting", active: true });
    expect(saveDisplay(completeStatus("old"), "A")?.phase).toBe("submitting");
    expect(formatMapConfigSaveDeployPhaseLabel("submitting")).toBe("Submitting");
    expect(formatMapConfigSaveDeployPhaseLabel("queued")).toBe("Queued");
    expect(formatMapConfigSaveDeployPhaseLabel("failed")).toBe("Save Failed");
  });

  it.each(["queued", "saving", "deploying"] as const)(
    "displays the daemon's %s row ahead of a pending request",
    (phase) => {
      expect(saveDisplay(runningStatus("C", phase), "A")).toEqual({
        requestId: "C",
        phase,
        active: true,
      });
    }
  );

  it("only considers daemon completion and failure terminal", () => {
    expect(isSaveDeployTerminal(runningStatus("r", "queued"))).toBe(false);
    expect(isSaveDeployTerminal(runningStatus("r", "saving"))).toBe(false);
    expect(isSaveDeployTerminal(completeStatus("r"))).toBe(true);
    expect(isSaveDeployTerminal(failedStatus("r"))).toBe(true);
  });

  it("displays completion without exposing host path, timestamps or diagnostics", () => {
    const row = {
      ...completeStatus("A"),
      path: "private",
      startedAt: "earlier",
      updatedAt: "later",
      deploy: {},
      details: {},
      error: "secret",
    };
    expect(saveDisplay(row)).toStrictEqual({ requestId: "A", phase: "complete", active: false });
  });

  it("shows confirmed deployment with a warning, never a false Save failure", () => {
    const row = saveDisplay({
      ...failedStatus("A"),
      deployed: true,
      safeFailureCategory: "cleanup",
    });
    expect(row).toStrictEqual({
      requestId: "A",
      phase: "saved-with-warning",
      active: false,
      safeFailureCategory: "cleanup",
    });
    if (!row) throw new Error("Missing saved receipt");
    expect(formatMapConfigSaveDeployPhaseLabel(row.phase)).toBe("Saved with warning");
    expect(saveDisplay({ ...runningStatus("A"), saved: true, deployed: true })?.phase).toBe(
      "deploying"
    );
  });

  it("displays only a safe category without changing the partial receipt or its guidance", () => {
    const row = failedStatus("A");
    expect(saveDisplay(row)).toStrictEqual({
      requestId: "A",
      phase: "failed",
      active: false,
      safeFailureCategory: "deployment",
    });
    expect(saveDeployFailureMessage(row.safeFailureCategory)).toBe(
      "Deploying the map configuration failed."
    );
    expect(row).toMatchObject({
      saved: true,
      deployed: false,
      recoveryActions: ["inspect-deploy-output", "copy-diagnostics"],
    });
  });
});
