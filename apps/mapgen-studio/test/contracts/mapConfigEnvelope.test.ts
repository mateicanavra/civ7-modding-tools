import {
  isMapConfigEnvelope,
  serializeMapConfigEnvelope,
  snapshotMapConfigEnvelope,
} from "@swooper/mapgen-config";
import { describe, expect, it } from "vitest";
import {
  createDefaultCiv7StudioSetupConfig,
  normalizeStudioSetupConfig,
} from "@/features/civ7Setup/setupConfig";

describe("map config envelope portability", () => {
  it("rejects a Date nested in the portable JSON payload", () => {
    expect(
      isMapConfigEnvelope({
        id: "test-map",
        name: "Test Map",
        description: "Portable envelope predicate test.",
        recipe: "standard",
        sortIndex: 1,
        latitudeBounds: { topLatitude: 80, bottomLatitude: -80 },
        config: { createdAt: new Date("2026-07-10T00:00:00.000Z") },
      })
    ).toBe(false);
  });

  it("rejects path-like and unstable config ids at every envelope admission", async () => {
    for (const id of [
      "../outside",
      "folder/config",
      "folder\\config",
      ".hidden",
      "trailing-",
      "double--dash",
      "Uppercase",
      "space separated",
      "config.json",
    ]) {
      expect(
        snapshotMapConfigEnvelope({
          id,
          name: "Hostile Id",
          description: "Unsafe config identity fixture.",
          recipe: "standard",
          sortIndex: 1,
          latitudeBounds: { topLatitude: 80, bottomLatitude: -80 },
          config: {},
        }),
        id
      ).toBeUndefined();
    }
  });

  it("rejects recursively unsafe own JSON keys before TypeBox can clone them", () => {
    for (const key of ["__proto__", "prototype", "constructor"]) {
      const raw = JSON.parse(
        `{"id":"test-map","name":"Test Map","description":"Unsafe key test.","recipe":"standard","sortIndex":1,"latitudeBounds":{"topLatitude":80,"bottomLatitude":-80},"config":{"nested":{"${key}":true}}}`
      );
      expect(isMapConfigEnvelope(raw), key).toBe(false);
      expect(snapshotMapConfigEnvelope(raw), key).toBeUndefined();
    }
  });

  it("clones immutable snapshots into schema-derived mutable wire DTOs", () => {
    const raw = {
      id: "test-map",
      name: "Test Map",
      description: "Portable envelope serialization test.",
      recipe: "standard",
      sortIndex: 1,
      latitudeBounds: { topLatitude: 80, bottomLatitude: -80 },
      config: { nested: [{ enabled: true }] },
    };
    const snapshot = snapshotMapConfigEnvelope(raw);
    expect(snapshot).toBeDefined();
    if (snapshot === undefined) return;

    const envelopeWire = serializeMapConfigEnvelope(snapshot);
    expect(envelopeWire).toEqual(snapshot);
    expect(envelopeWire).not.toBe(snapshot);
    expect(envelopeWire.config).not.toBe(snapshot.config);
    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(Object.isFrozen(envelopeWire)).toBe(false);
  });

  it("isolates and freezes map-envelope snapshots", () => {
    const raw = {
      id: "test-map",
      name: "Test Map",
      description: "Snapshot isolation test.",
      recipe: "standard",
      sortIndex: 1,
      latitudeBounds: { topLatitude: 80, bottomLatitude: -80 },
      config: { nested: { label: "before" } },
    };
    const snapshot = snapshotMapConfigEnvelope(raw);
    expect(snapshot).toBeDefined();
    if (snapshot === undefined) return;

    raw.config.nested.label = "after";

    expect(snapshot.config).toEqual({ nested: { label: "before" } });
    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(Object.isFrozen(snapshot.config)).toBe(true);
    expect(Object.isFrozen(snapshot.config.nested)).toBe(true);
  });

  it("returns fresh frozen setup defaults and normalized snapshots", () => {
    const firstDefault = createDefaultCiv7StudioSetupConfig();
    const secondDefault = createDefaultCiv7StudioSetupConfig();
    const firstNormalizedDefault = normalizeStudioSetupConfig(undefined);
    const secondNormalizedDefault = normalizeStudioSetupConfig(undefined);
    const normalized = normalizeStudioSetupConfig({
      gameOptions: { Difficulty: "DIFFICULTY_PRINCE" },
      mapOptions: {},
      playerOptions: [{ playerId: 1, options: { PlayerLeader: "LEADER_TEST" } }],
    });

    expect(firstDefault).not.toBe(secondDefault);
    expect(firstDefault.playerOptions).not.toBe(secondDefault.playerOptions);
    expect(firstNormalizedDefault).not.toBe(secondNormalizedDefault);
    expect(Object.isFrozen(firstDefault)).toBe(true);
    expect(Object.isFrozen(firstDefault.gameOptions)).toBe(true);
    expect(Object.isFrozen(firstDefault.playerOptions)).toBe(true);
    expect(Object.isFrozen(firstDefault.playerOptions[0])).toBe(true);
    expect(Object.isFrozen(firstNormalizedDefault)).toBe(true);
    expect(Object.isFrozen(normalized)).toBe(true);
    expect(Object.isFrozen(normalized.gameOptions)).toBe(true);
    expect(Object.isFrozen(normalized.playerOptions[0]?.options)).toBe(true);
  });
});
