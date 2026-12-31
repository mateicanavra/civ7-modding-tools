import { type BigIntStats, constants } from "node:fs";
import { lstat, open } from "node:fs/promises";
import { dirname, isAbsolute } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { decodeBoundedJsonLogSeries } from "@civ7/mapgen-core/lib/log";
import type { RunCorrelation } from "@civ7/studio-run-workspace";
import type { LaunchEnvelope } from "@civ7/studio-run-workspace/launch-envelope";
import { classifyCiv7MapgenLogFailure } from "./logFailure.js";
import { parseSwooperMapgenLogEvidence } from "./swooperLogEvidence.js";

type LogRequest = Readonly<{ correlation: RunCorrelation; launchEnvelope: LaunchEnvelope }>;

function sameFile(a: BigIntStats, b: BigIntStats) {
  return a.dev === b.dev && a.ino === b.ino && a.birthtimeNs === b.birthtimeNs;
}

function stillAppending(before: BigIntStats, after: BigIntStats) {
  return (
    sameFile(before, after) &&
    after.nlink === 1n &&
    (after.size > before.size || (after.size === before.size && after.ctimeNs === before.ctimeNs))
  );
}

async function snapshot(path: string, directory: BigIntStats) {
  const leaf = await lstat(path, { bigint: true }).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (!sameFile(directory, await lstat(dirname(path), { bigint: true })))
    throw new Error("Scripting log directory changed.");
  if (!leaf) return null;
  if (!leaf.isFile() || leaf.nlink !== 1n) throw new Error("Expected a regular scripting log.");
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await file.stat({ bigint: true });
    if (!stillAppending(leaf, stat))
      throw new Error("Scripting log replaced or truncated during open.");
    const bytes = await file.readFile();
    const after = await lstat(path, { bigint: true });
    if (
      !stillAppending(stat, after) ||
      BigInt(bytes.length) < stat.size ||
      BigInt(bytes.length) > after.size
    )
      throw new Error("Scripting log changed during capture.");
    // Growth can be a longer rewrite. Read through the sampled boundary in
    // one pass so a vanished start cannot be joined to a later completion.
    if (after.size > stat.size) {
      const sample = Buffer.alloc(Number(after.size));
      const { bytesRead } = await file.read(sample, 0, sample.length, 0);
      const end = await lstat(path, { bigint: true });
      if (
        bytesRead !== sample.length ||
        !stillAppending(after, end) ||
        !sample.subarray(0, bytes.length).equals(bytes)
      )
        throw new Error("Scripting log changed during append.");
      return { stat, bytes: sample };
    }
    return { stat, bytes };
  } finally {
    await file.close();
  }
}

// The historical parser selects the last matching pair. A live interval must account
// for every lifecycle line, including fragments the bounded decoder would discard.
function singleGeneration(text: string) {
  const start = "[mapgen-evidence]";
  const finish = "[mapgen-complete]";
  const starts: string[] = [];
  const finishes: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.includes(start)) {
      if (finishes.length || line.includes(finish)) return false;
      starts.push(line);
    } else if (line.includes(finish)) {
      finishes.push(line);
    }
  }
  function complete(parts: string[], marker: string) {
    const series = decodeBoundedJsonLogSeries(parts, marker);
    return series.length === 1 && series[0]?.partCount === parts.length;
  }
  return complete(starts, start) && complete(finishes, finish);
}

/** Bound one observation to the original directory and all previously sampled bytes. */
export function createFreshLogReader(path: string, timeoutMs = 90_000) {
  if (!isAbsolute(path)) throw new Error("Expected an absolute scripting log path.");
  return async function prepareLog({ launchEnvelope, correlation }: LogRequest) {
    const directory = await lstat(dirname(path), { bigint: true });
    if (!directory.isDirectory()) throw new Error("Expected a scripting log directory.");
    let previous = await snapshot(path, directory);
    const offset = previous?.bytes.length ?? 0;
    const capturedAt = BigInt(Date.now());
    const deadline = performance.now() + timeoutMs;
    let lost = false;
    const { requestId, canonicalConfigDigest, launchEnvelopeDigest } = correlation;
    const seed = launchEnvelope.seed;
    return async function readFreshLog() {
      while (!lost && (timeoutMs === 0 || performance.now() <= deadline)) {
        const current = await snapshot(path, directory).catch(() => {
          lost = true;
          return null;
        });
        if (lost) return null;
        if (
          previous &&
          (!current ||
            !sameFile(previous.stat, current.stat) ||
            !current.bytes.subarray(0, previous.bytes.length).equals(previous.bytes))
        ) {
          lost = true;
          return null;
        }
        // ENOENT is a valid initial cursor only for a demonstrably new file.
        // Reject older files moved into the slot, including ambiguous clock ticks.
        if (
          !previous &&
          current &&
          (current.stat.birthtimeMs <= capturedAt || current.stat.birthtimeMs > BigInt(Date.now()))
        ) {
          lost = true;
          return null;
        }
        previous = current;
        const text = current?.bytes.subarray(offset).toString("utf8") ?? "";
        if (text.includes("Map generation failed:") || classifyCiv7MapgenLogFailure(text))
          return null;
        if (timeoutMs > 0 && performance.now() > deadline) return null;
        if (text.endsWith("\n") && singleGeneration(text)) {
          return (
            parseSwooperMapgenLogEvidence({
              text,
              logPath: path,
              observedAt: new Date().toISOString(),
              requestId,
              canonicalConfigDigest,
              launchEnvelopeDigest,
              seed,
            }) ?? null
          );
        }
        const remaining = deadline - performance.now();
        if (remaining <= 0) return null;
        await delay(Math.min(1000, remaining));
      }
      return null;
    };
  };
}
