import { materializationStatus } from "@civ7/studio-run-workspace/materialization-evidence";
import { Value } from "typebox/value";
import { describe, expect, it } from "vitest";

describe("Run in Game materialization contract", () => {
  it("accepts launchEnvelopeDigest and rejects the retired envelopeHash field", () => {
    const materialization = {
      mapScript: "{civ7-controller}/maps/studio-run.js",
      canonicalConfigDigest: "canonical-config-digest",
      launchEnvelopeDigest: "launch-envelope-digest",
      generationManifestDigest: "generation-manifest-digest",
      runArtifactId: "run-artifact",
      generatedModRoot: "/tmp/generated-mod",
      generatedModFileCount: 1,
      generatedModDigest: "script-digest",
      mapRowId: "MAP_STUDIO_RUN",
    };

    expect(Value.Check(materializationStatus, materialization)).toBe(true);
    expect(
      Value.Check(materializationStatus, {
        ...materialization,
        envelopeHash: materialization.launchEnvelopeDigest,
      })
    ).toBe(false);
  });
});
