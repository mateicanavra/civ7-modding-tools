import { lstat, readFile } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import type { OperationsAdapters } from "@civ7/operations/client";
import { classifyCiv7MapgenLogFailure } from "./logFailure.js";
import { parseSwooperMapgenLogEvidence } from "./swooperLogEvidence.js";

type SetupRequest = Parameters<NonNullable<OperationsAdapters["observation"]>["prepare"]>[0];

async function bytes(path: string) {
  if (!(await lstat(path)).isFile()) throw new Error("Expected a regular scripting log.");
  return readFile(path);
}

/** Take the baseline before dispatch. Touching stale bytes is not a new observation. */
export function createFreshLogReader(path: string, timeoutMs = 90_000) {
  if (!isAbsolute(path)) throw new Error("Expected an absolute scripting log path.");
  return async function prepareLog({ launchEnvelope, installation }: SetupRequest) {
    const baseline = await bytes(path);
    const { requestId, canonicalConfigDigest, launchEnvelopeDigest } = installation.correlation;
    const seed = launchEnvelope.seed;
    return async function readFreshLog() {
      const deadline = Date.now() + timeoutMs;
      do {
        const current = await bytes(path);
        const offset = current.subarray(0, baseline.length).equals(baseline) ? baseline.length : 0;
        const text = current.subarray(offset).toString("utf8");
        if (classifyCiv7MapgenLogFailure(text)) return null;
        const evidence = parseSwooperMapgenLogEvidence({
          text,
          logPath: path,
          observedAt: new Date().toISOString(),
          requestId,
          canonicalConfigDigest,
          launchEnvelopeDigest,
          seed,
        });
        if (evidence) return evidence;
        if (Date.now() >= deadline) return null;
        await delay(Math.min(1000, deadline - Date.now()));
      } while (true);
    };
  };
}
