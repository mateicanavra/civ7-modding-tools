import type { MapConfigEnvelope } from "@civ7/mapgen-config";
import { canonicalValueDigest } from "@civ7/studio-run-workspace";
import { createORPCErrorFromJson } from "@orpc/client";
import { beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("@/lib/orpc", () => ({
  orpcClient: {
    saveDeploy: { start: vi.fn() },
  },
}));

import { saveRepoBackedConfig } from "@/features/mapConfigSave/api";
import { orpcClient } from "@/lib/orpc";
import { completeStatus } from "./fixtures";

const saveDeployRpc = vi.mocked(orpcClient.saveDeploy.start);

const origin = { serverInstanceId: "source", serverStartedAt: "2026-06-01T00:00:00Z" };
const canonicalConfig: MapConfigEnvelope = {
  id: "studio-current",
  name: "Studio Current",
  description: "Safe Save/Deploy request fixture.",
  recipe: "standard",
  sortIndex: 9999,
  latitudeBounds: { topLatitude: 80, bottomLatitude: -80 },
  config: { nested: { enabled: true } },
};

const startingCopy = { digest: canonicalValueDigest(canonicalConfig), mustExist: false };

describe("saveRepoBackedConfig", () => {
  beforeEach(() => {
    saveDeployRpc.mockReset();
  });

  test("does not convert a transport loss into a failed save or a retry", async () => {
    saveDeployRpc.mockRejectedValue(new Error("private wire details"));
    const result = await saveRepoBackedConfig({
      requestId: "a",
      origin,
      intent: "current",
      startingCopy,
      canonicalConfig,
    });
    expect(result.isSuccess).toBe(false);
    expect(Boolean(result.definedError)).toBe(false);
    expect(saveDeployRpc).toHaveBeenCalledTimes(1);
  });
  test("keeps the declared refusal category and guidance on the original oRPC error", async () => {
    saveDeployRpc.mockRejectedValue(
      createORPCErrorFromJson({
        code: "CONFLICT",
        defined: true,
        message: "private wire details",
        data: {
          beforeWrite: true,
          requestId: "a",
          safeFailureCategory: "ownership",
          recoveryActions: ["retry-status"],
        },
      })
    );
    const result = await saveRepoBackedConfig({
      requestId: "a",
      origin,
      intent: "current",
      startingCopy,
      canonicalConfig,
    });
    expect(Boolean(result.definedError)).toBe(true);
    if (!result.definedError) throw new Error("Expected a defined refusal");
    expect(result.error.code).toBe("CONFLICT");
    expect(result.error.data).toEqual({
      beforeWrite: true,
      requestId: "a",
      safeFailureCategory: "ownership",
      recoveryActions: ["retry-status"],
    });
    expect(result.data).toBeUndefined();
  });
  test("sends only the canonical envelope and explicit operation options", async () => {
    const status = completeStatus("save-1");
    saveDeployRpc.mockResolvedValue(status);

    const result = await saveRepoBackedConfig({
      requestId: "save-1",
      origin,
      intent: "create",
      canonicalConfig,
    });

    expect(saveDeployRpc).toHaveBeenCalledWith({
      requestId: "save-1",
      origin,
      intent: "create",
      canonicalConfig,
    });
    expect(saveDeployRpc.mock.calls[0]?.[0]).not.toHaveProperty("sourcePath");
    expect(result.isSuccess).toBe(true);
    expect(result.data).toBe(status);
  });
});
