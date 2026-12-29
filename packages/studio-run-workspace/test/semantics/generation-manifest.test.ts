import { createHash } from "node:crypto";
import type { JsonWireObject } from "@swooper/mapgen-config";
import { describe, expect, test } from "vitest";
import {
  buildStudioRunGenerationManifest,
  buildStudioRunGenerationManifestPayload,
  canonicalSortedJson,
  canonicalValueDigest,
  createRunArtifactId,
  generationManifestDigest,
  parseStudioRunGenerationManifest,
  parseStudioRunManifestFile,
  prepareStudioRunManifestFile,
  type StudioRunGenerationManifestInput,
} from "../../src/index.js";

describe("Studio Run generation manifest", () => {
  test("persists the same UTF-8 identities as the original host, independently of storage", () => {
    const input = manifestInput({ config: { label: "m\u00f6bius \ud83d\uddfa", missing: null } });
    const { text, reference } = prepareStudioRunManifestFile(input);
    const manifest = parseStudioRunManifestFile(text, input.requestId);
    const hash = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");
    expect(createRunArtifactId(input.requestId)).toBe(`run-${hash(input.requestId).slice(0, 20)}`);
    expect(reference.generationManifestDigest).toBe(hash(canonicalSortedJson(manifest.payload)));
    expect(reference.correlation.launchEnvelopeDigest).toBe(
      hash(canonicalSortedJson(input.launchEnvelope))
    );
    expect(text).toBe(`${JSON.stringify(manifest, null, 2)}\n`);
    expect(() => parseStudioRunManifestFile(text, "wrong")).toThrow("different request workspace");
  });

  test("preserves signed seed boundaries and rejects invalid manifest seed values", () => {
    const input = manifestInput();
    const boundaryPayload = buildStudioRunGenerationManifestPayload({
      ...input,
      launchEnvelope: {
        ...input.launchEnvelope,
        seed: -0x8000_0000,
        gameSeed: 0x7fff_ffff,
      },
    });
    const boundaryManifest = buildStudioRunGenerationManifest(boundaryPayload);

    expect(parseStudioRunGenerationManifest(boundaryManifest).payload.launchEnvelope).toMatchObject(
      {
        seed: -0x8000_0000,
        gameSeed: 0x7fff_ffff,
      }
    );

    for (const [field, value] of [
      ["seed", 1.5],
      ["gameSeed", -1.5],
      ["seed", -0x8000_0001],
      ["gameSeed", 0x8000_0000],
    ] as const) {
      const payload = {
        ...boundaryPayload,
        launchEnvelope: { ...boundaryPayload.launchEnvelope, [field]: value },
      };
      expect(() =>
        parseStudioRunGenerationManifest({
          payload,
          generationManifestDigest: canonicalValueDigest(payload),
        })
      ).toThrow("Invalid StudioRunGenerationManifest");
    }
  });

  test("computes the manifest digest from canonical sorted payload JSON only", () => {
    const payload = buildStudioRunGenerationManifestPayload(
      manifestInput({
        config: { alpha: { z: 1, a: 2 } },
      })
    );
    const samePayloadDifferentKeyOrder = {
      ...payload,
      workspace: {
        generatedModRoot: payload.workspace.generatedModRoot,
        generationManifestPath: payload.workspace.generationManifestPath,
        requestRoot: payload.workspace.requestRoot,
      },
    };
    const manifest = buildStudioRunGenerationManifest(payload);
    const wrapperWithDifferentPersistedDigest = {
      ...manifest,
      generationManifestDigest: "not-part-of-payload",
    };

    expect(payload.schemaVersion).toBe(3);
    expect(canonicalSortedJson(payload)).toContain('"alpha":{"a":2,"z":1}');
    expect(generationManifestDigest(samePayloadDifferentKeyOrder)).toBe(
      manifest.generationManifestDigest
    );
    expect(generationManifestDigest(wrapperWithDifferentPersistedDigest.payload)).toBe(
      manifest.generationManifestDigest
    );
    expect(parseStudioRunGenerationManifest(manifest)).toEqual(manifest);
    expect(() =>
      parseStudioRunGenerationManifest({
        ...manifest,
        payload: {
          ...manifest.payload,
          unexpected: true,
        },
      })
    ).toThrow("Invalid StudioRunGenerationManifest");
    const legacyPayload = { ...manifest.payload, schemaVersion: 2 };
    expect(() =>
      parseStudioRunGenerationManifest({
        payload: legacyPayload,
        generationManifestDigest: canonicalValueDigest(legacyPayload),
      })
    ).toThrow("Invalid StudioRunGenerationManifest");
    expect(() =>
      parseStudioRunGenerationManifest({
        ...manifest,
        generationManifestDigest: "0".repeat(64),
      })
    ).toThrow("digest does not match payload");
    expect(() =>
      parseStudioRunGenerationManifest(
        buildStudioRunGenerationManifest({
          ...manifest.payload,
          runArtifactId: createRunArtifactId("other-request"),
        })
      )
    ).toThrow("runArtifactId does not match requestId");
    expect(() =>
      parseStudioRunGenerationManifest(
        buildStudioRunGenerationManifest({
          ...manifest.payload,
          workspace: {
            ...manifest.payload.workspace,
            requestRoot: ".mapgen-studio/run-in-game/other-request",
          },
        })
      )
    ).toThrow("requestRoot does not match requestId");
    expect(() =>
      parseStudioRunGenerationManifest(
        buildStudioRunGenerationManifest({
          ...manifest.payload,
          canonicalConfigDigest: "not-a-digest",
        })
      )
    ).toThrow("Invalid StudioRunGenerationManifest");
    const changedLaunchEnvelope = {
      ...manifest.payload.launchEnvelope,
      canonicalConfig: {
        ...manifest.payload.launchEnvelope.canonicalConfig,
        name: "Changed after admission",
      },
    };
    expect(() =>
      parseStudioRunGenerationManifest(
        buildStudioRunGenerationManifest({
          ...manifest.payload,
          launchEnvelope: changedLaunchEnvelope,
          canonicalConfigDigest: canonicalValueDigest(changedLaunchEnvelope.canonicalConfig),
        })
      )
    ).toThrow("launchEnvelopeDigest does not match launch envelope");
    const incompleteCanonicalConfig = {
      id: manifest.payload.launchEnvelope.canonicalConfig.id,
      recipe: manifest.payload.launchEnvelope.canonicalConfig.recipe,
      config: manifest.payload.launchEnvelope.canonicalConfig.config,
    };
    const incompleteLaunchEnvelope = {
      ...manifest.payload.launchEnvelope,
      canonicalConfig: incompleteCanonicalConfig,
    };
    const selfConsistentlyRehashedManifest = {
      payload: {
        ...manifest.payload,
        launchEnvelope: incompleteLaunchEnvelope,
        canonicalConfigDigest: canonicalValueDigest(incompleteCanonicalConfig),
        launchEnvelopeDigest: canonicalValueDigest(incompleteLaunchEnvelope),
      },
      generationManifestDigest: "",
    };
    selfConsistentlyRehashedManifest.generationManifestDigest = canonicalValueDigest(
      selfConsistentlyRehashedManifest.payload
    );
    expect(() => parseStudioRunGenerationManifest(selfConsistentlyRehashedManifest)).toThrow(
      "Invalid StudioRunGenerationManifest"
    );
    const rehashedPayloadWithSiblingRequest = {
      ...manifest.payload,
      request: {
        recipeId: manifest.payload.launchEnvelope.canonicalConfig.recipe,
        seed: manifest.payload.launchEnvelope.seed,
        mapSize: manifest.payload.launchEnvelope.worldSettings.mapSize,
        setupConfig: manifest.payload.launchEnvelope.setupConfig,
      },
    };
    expect(() =>
      parseStudioRunGenerationManifest({
        payload: rehashedPayloadWithSiblingRequest,
        generationManifestDigest: canonicalValueDigest(rehashedPayloadWithSiblingRequest),
      })
    ).toThrow("Invalid StudioRunGenerationManifest");
  });
});

function manifestInput(
  overrides: Readonly<{
    requestId?: string;
    config?: JsonWireObject;
    resources?: NonNullable<
      StudioRunGenerationManifestInput["launchEnvelope"]["worldSettings"]["resources"]
    >;
  }> = {}
): StudioRunGenerationManifestInput {
  const config = overrides.config ?? {};
  const canonicalConfig = {
    id: "studio-current",
    name: "Studio Current",
    description: "Current Studio editor configuration.",
    recipe: "standard" as const,
    sortIndex: 9999,
    latitudeBounds: { topLatitude: 80, bottomLatitude: -80 },
    config,
  };
  const launchEnvelope = {
    seed: 43,
    gameSeed: 47,
    worldSettings: {
      mapSize: "MAPSIZE_STANDARD",
      ...(overrides.resources === undefined ? {} : { resources: overrides.resources }),
    },
    setupConfig: {
      gameOptions: {},
      mapOptions: {},
      playerOptions: [{ playerId: 0, options: {} }],
    },
    canonicalConfig,
  };
  return {
    requestId: overrides.requestId ?? "studio-run-in-game-digest",
    launchEnvelope,
  };
}
