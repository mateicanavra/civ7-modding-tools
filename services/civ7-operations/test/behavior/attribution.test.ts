import { expect, test } from "bun:test";
import type { RunInGameMaterializationStatus } from "@civ7/studio-run-workspace/materialization-evidence";
import { fixture, run, until } from "../support/service/fixture.js";

// Change one fact on one side only. A failed readback follows promotion, so
// the caller cannot be told that no files changed or that launch is safe.
function rejectBeforeLaunch(name: string, alter: (m: RunInGameMaterializationStatus) => void) {
  test("refuse launch after promotion: " + name, async () => {
    const { realization, client, calls } = fixture();
    const deploy = realization.deployTemporary;
    realization.deployTemporary = async (...args) => {
      const installed = await deploy(...args);
      const materialization = { ...installed.materialization };
      alter(materialization);
      return { ...installed, materialization };
    };
    const { requestId, diagnosticsId } = await client.runInGame.start(run);
    const receipt = await until(
      () => client.runInGame.status({ ...run, requestId }),
      (value) => value.status !== "running"
    );
    expect(receipt).toMatchObject({
      status: "uncertain",
      safeFailureCategory: "attribution",
      recoveryActions: ["copy-diagnostics", "retry-status"],
    });
    const detail = await client.runInGame.diagnostics({ diagnosticsId });
    expect(detail.ok && detail.diagnostics.sections).toEqual({ operation: receipt });
    expect(calls.filter((c) => c !== "event")).toEqual([
      "acquire",
      "manifest",
      "generate",
      "temporary",
      "cleanup",
      "release",
    ]);
  });
}

for (const field of [
  "canonicalConfigDigest",
  "launchEnvelopeDigest",
  "generationManifestDigest",
  "runArtifactId",
  "generatedModRoot",
  "generatedModFileCount",
  "generatedModDigest",
  "mapRowId",
  "mapScript",
  "localModScript",
  "deployedModScript",
  "localModScriptContent",
  "deployedModScriptContent",
] as const) {
  rejectBeforeLaunch("missing " + field, (m) => {
    delete m[field];
  });
}

for (const side of ["localModScript", "deployedModScript"] as const) {
  rejectBeforeLaunch(side + " hash differs", (m) => {
    const script = m[side];
    if (!script) throw new Error("Expected script identity");
    m[side] = { ...script, sha256: "changed" };
  });
  const field = `${side}Content` as const;
  rejectBeforeLaunch(side + " content describes another path", (m) => {
    const content = m[field];
    if (!content) throw new Error("Expected script content");
    m[field] = { ...content, path: "another-script" };
  });
  for (const id of [
    "run-request-id",
    "run-canonical-config-digest",
    "run-launch-envelope-digest",
  ]) {
    for (const fault of ["absent", "false", "wrong value", "contradictory duplicate"]) {
      rejectBeforeLaunch([side, id, fault].join(" "), (m) => {
        const content = m[field];
        if (!content) throw new Error("Expected script content");
        const markers = content.markers.flatMap((item) => {
          if (item.id !== id) return [item];
          if (fault === "absent") return [];
          if (fault === "false") return [{ ...item, present: false }];
          if (fault === "wrong value") return [{ ...item, marker: "foreign" }];
          return [item, { ...item, present: false }];
        });
        m[field] = { ...content, markers };
      });
    }
  }
}

for (const missing of ["civSetup", "runtime", "log"] as const) {
  for (const outcome of ["returned null", "threw"] as const) {
    test("preserve independent facts when the " + missing + " read " + outcome, async () => {
      const { host, client, calls, disk, boot } = fixture();
      const prepare = host.observation.prepare;
      async function unavailable() {
        if (outcome === "threw") throw new Error("private adapter failure");
        return null;
      }
      host.observation.prepare = async (request) => {
        const session = await prepare(request);
        return {
          ...session,
          readSetup() {
            calls.push("setup");
            return missing === "civSetup" ? unavailable() : session.readSetup();
          },
          readRuntime() {
            calls.push("runtime");
            return missing === "runtime" ? unavailable() : session.readRuntime();
          },
          readFreshLog() {
            calls.push("log");
            return missing === "log" ? unavailable() : session.readFreshLog();
          },
        };
      };
      const { requestId, diagnosticsId } = await client.runInGame.start(run);
      const receipt = await until(
        () => client.runInGame.status({ ...run, requestId }),
        (value) => value.status !== "running"
      );
      expect(receipt).toMatchObject({
        status: "uncertain",
        safeFailureCategory: outcome === "threw" ? "runtime-observation" : "attribution",
        recoveryActions: ["copy-diagnostics", "retry-status"],
      });
      const record = disk.get("run-in-game/" + requestId);
      if (!record) throw new Error("Missing terminal record");
      expect(record.content).not.toContain("private adapter failure");
      const { authorship, correlation, materialization } = JSON.parse(record.content).sections;
      expect(authorship.unresolvedLinks).toEqual(["runtime.loadedArtifact", missing]);
      expect(authorship.materialization).toEqual(materialization);
      if (missing === "civSetup") expect(authorship.civSetup).toEqual({});
      else expect(authorship.civSetup).toMatchObject({ mapSeed: 43, gameSeed: 47 });
      if (missing === "runtime") expect(authorship.runtime).toEqual({});
      else expect(authorship.runtime).toMatchObject({ seed: 43, sourceSnapshotId: "game" });
      if (missing === "log") expect(authorship.log).toBeUndefined();
      else {
        const payload = { ...correlation, seed: 43, dimensions: { width: 8, height: 4 } };
        expect(authorship.log.evidencePayload).toEqual(payload);
        expect(authorship.log.completionPayload).toEqual(payload);
      }
      const resumed = boot({ ...host, observation: null })();
      expect(await resumed.runInGame.status({ ...run, requestId })).toEqual(receipt);
      const detail = await resumed.runInGame.diagnostics({ diagnosticsId });
      expect(detail.ok && detail.diagnostics.sections).toEqual({
        operation: receipt,
        dispatch: "sent",
      });
      expect(calls.filter((c) => c !== "event")).toEqual([
        "acquire",
        "manifest",
        "generate",
        "temporary",
        "launch",
        "setup",
        "runtime",
        "log",
        "cleanup",
        "release",
      ]);
    });
  }
}

// The absent game-to-artifact link is common to every case. Only the changed
// observation should add another mismatch to the retained evidence.
for (const [name, setup, runtime, log, extra] of [
  ["matching player count", { playerCount: 6 }, {}, {}, []],
  ["missing requested player count", {}, {}, {}, ["civSetup.playerCount"]],
  ["other player count", { playerCount: 7 }, {}, {}, ["civSetup.playerCount"]],
  ["map seed", { playerCount: 6, mapSeed: 44 }, {}, {}, ["civSetup.mapSeed"]],
  ["game seed", { playerCount: 6, gameSeed: 48 }, {}, {}, ["civSetup.gameSeed"]],
  ["runtime seed", { playerCount: 6 }, { seed: 44 }, {}, ["runtime.seed"]],
  ["log seed", { playerCount: 6 }, {}, { seed: 44 }, ["log.seed"]],
  ["runtime width", { playerCount: 6 }, { width: 9, plotCount: 36 }, {}, ["log.dimensions"]],
  ["runtime height", { playerCount: 6 }, { height: 5, plotCount: 40 }, {}, ["log.dimensions"]],
  ["log request", { playerCount: 6 }, {}, { requestId: "other" }, ["log.requestId"]],
  [
    "log config",
    { playerCount: 6 },
    {},
    { canonicalConfigDigest: "other" },
    ["log.canonicalConfigDigest"],
  ],
  [
    "log envelope",
    { playerCount: 6 },
    {},
    { launchEnvelopeDigest: "other" },
    ["log.launchEnvelopeDigest"],
  ],
] as const) {
  test("retain independent observations after dispatch: " + name, async () => {
    const { host, client, calls, disk } = fixture();
    const prepare = host.observation.prepare;
    host.observation.prepare = async (request) => {
      const session = await prepare(request);
      return {
        ...session,
        async readSetup() {
          const sample = await session.readSetup();
          if (!sample) return null;
          const { playerCount: _, ...rest } = sample;
          return { ...rest, ...setup };
        },
        async readRuntime() {
          const sample = await session.readRuntime();
          return sample && { ...sample, ...runtime };
        },
        async readFreshLog() {
          const sample = await session.readFreshLog();
          return sample && { ...sample, ...log };
        },
      };
    };
    const attempt = {
      ...run,
      worldSettings: { ...run.worldSettings, playerCount: 6 },
    };
    const { requestId } = await client.runInGame.start(attempt);
    const receipt = await until(
      () => client.runInGame.status(attempt),
      (value) => value.status !== "running"
    );
    expect(receipt).toMatchObject({ status: "uncertain", safeFailureCategory: "attribution" });
    const record = disk.get("run-in-game/" + requestId);
    if (!record) throw new Error("Missing terminal record");
    const { authorship } = JSON.parse(record.content).sections;
    expect(authorship.status).toBe("unresolved");
    expect(authorship.unresolvedLinks).toEqual(["runtime.loadedArtifact", ...extra]);
    expect(authorship.request.playerCount).toBe(6);
    expect(authorship.civSetup.playerCount).toBe(
      "playerCount" in setup ? setup.playerCount : undefined
    );
    expect(calls.filter((c) => c === "launch")).toHaveLength(1);
  });
}
