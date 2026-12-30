import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type TraceEvent, TraceEventSchema, type TraceJsonObject } from "@civ7/mapgen-core";
import { admitPathVizManifest, type PathVizManifest } from "@civ7/mapgen-viz";
import { Value } from "typebox/value";

export type { PathVizGridLayer, PathVizManifest } from "@civ7/mapgen-viz";

/** Step event whose diagnostic payload is a JSON-style data record. */
export type TraceDataRecordEvent = Extract<TraceEvent, { kind: "step.event" }> &
  Readonly<{ data: TraceJsonObject }>;

function readDumpText(runDirectory: string, file: "manifest.json" | "trace.jsonl"): string {
  const bytes = readFileSync(join(runDirectory, file));
  try {
    // Replacing invalid bytes with U+FFFD could make different run identities match.
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new TypeError(`Invalid UTF-8 in ${file}.`);
  }
}

function parseDumpJson(text: string, location: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new TypeError(`Invalid JSON at ${location}.`);
  }
}

function parseTraceEvent(value: unknown): TraceEvent | null {
  try {
    return Value.Parse(TraceEventSchema, value);
  } catch {
    return null;
  }
}

/**
 * Loads and admits the closed path-backed Viz v2 manifest for one diagnostic map run.
 * The boundary refuses legacy versions, malformed path references, and layers whose stage/step
 * execution identity is absent from the manifest's admitted step inventory.
 */
export function readPathVizManifest(runDirectory: string): PathVizManifest {
  const input = parseDumpJson(readDumpText(runDirectory, "manifest.json"), "manifest.json");
  return admitPathVizManifest(input);
}

/** Validate the whole attempt before a caller selects events. Failed runs remain inspectable. */
export function readDumpTrace(runDirectory: string): Readonly<{
  success: boolean;
  events: readonly TraceEvent[];
}> {
  const manifest = readPathVizManifest(runDirectory);
  const lines = readDumpText(runDirectory, "trace.jsonl").split(/\r?\n/);
  if (lines.at(-1) === "") lines.pop();

  // A step can emit trace without a visualization. Shared identities must still agree.
  const steps = new Map(manifest.steps.map((step) => [step.stepId, step]));
  const ids = new Map(manifest.steps.map((step) => [step.stepIndex, step.stepId]));
  const events = lines.map((line, index): TraceEvent => {
    const location = `trace.jsonl line ${index + 1}`;
    const event = parseDumpJson(line, location);
    if (!Value.Check(TraceEventSchema, event)) {
      throw new TypeError(`Invalid trace event at ${location}.`);
    }
    if (event.runId !== manifest.runId || event.planFingerprint !== manifest.planFingerprint) {
      throw new TypeError(`Run or plan at ${location} does not match manifest.json.`);
    }
    if (event.kind === "run.start") {
      if (index !== 0) throw new TypeError(`Unexpected run.start at ${location}.`);
    } else if (event.kind === "run.finish") {
      if (index !== lines.length - 1) throw new TypeError(`Nonterminal run.finish at ${location}.`);
    } else {
      if (!Number.isSafeInteger(event.stepIndex)) {
        throw new TypeError(`Unsafe step index at ${location}.`);
      }
      const step = steps.get(event.stepId);
      const id = ids.get(event.stepIndex);
      if (
        (step && (step.stageId !== event.stageId || step.stepIndex !== event.stepIndex)) ||
        (id !== undefined && id !== event.stepId)
      ) {
        throw new TypeError(`Conflicting step identity at ${location}.`);
      }
      steps.set(event.stepId, event);
      ids.set(event.stepIndex, event.stepId);
    }
    return event;
  });
  if (events[0]?.kind !== "run.start")
    throw new TypeError("Expected run.start first in trace.jsonl.");
  const finish = events.at(-1);
  if (finish?.kind !== "run.finish")
    throw new TypeError("Expected run.finish last in trace.jsonl.");
  return { success: finish.success, events };
}

/**
 * Reads a diagnostic JSONL trace as best-effort closed execution evidence.
 * Blank, malformed, legacy, or incomplete rows are dropped without weakening the returned union.
 * Use readDumpTrace for evidence attributed to a particular dump.
 */
export function readTraceEvents(runDirectory: string): TraceEvent[] {
  const text = readFileSync(join(runDirectory, "trace.jsonl"), "utf8");
  return text
    .split("\n")
    .filter(Boolean)
    .map((line): TraceEvent | null => {
      try {
        return parseTraceEvent(JSON.parse(line) as unknown);
      } catch {
        return null;
      }
    })
    .filter((event): event is TraceEvent => event !== null);
}

/** Narrows a closed trace event to authored step evidence with record-shaped diagnostic data. */
export function isTraceDataRecordEvent(event: TraceEvent): event is TraceDataRecordEvent {
  if (event.kind !== "step.event") return false;
  const data = event.data;
  if (data == null || typeof data !== "object" || Array.isArray(data)) return false;
  const prototype = Object.getPrototypeOf(data);
  return prototype === Object.prototype || prototype === null;
}
