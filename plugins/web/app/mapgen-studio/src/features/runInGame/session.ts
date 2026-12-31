import { freezeSnapshot, snapshotMapConfigEnvelope } from "@civ7/mapgen-config";
import { type LaunchEnvelope, runAttempt } from "@civ7/studio-run-workspace/launch-envelope";
import { Value } from "typebox/value";
import type { orpcClient } from "../../lib/orpc";

export type RunAttempt = Parameters<typeof orpcClient.runInGame.start>[0];
// Keep the original single-attempt representation until the player submits another draft.
export type RunSession = RunAttempt | { previous: RunAttempt; latest: RunAttempt } | null;

const key = "mapgen-studio.run-in-game.v1";

function validate(value: unknown): RunAttempt {
  Value.Assert(runAttempt, value);
  if (!snapshotMapConfigEnvelope(value.canonicalConfig)) throw new TypeError("Invalid map");
  freezeSnapshot(value);
  return value;
}

/** Create once. A lookup always carries the original origin, even across daemon restarts. */
export function createRunAttempt(launch: LaunchEnvelope, origin: RunAttempt["origin"]): RunAttempt {
  return validate(structuredClone({ ...launch, origin, requestId: crypto.randomUUID() }));
}

/** Only the submitted wire value survives reload. A local record cannot prove admission. */
export function readRunSession(): RunSession | "unavailable" {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (raw === null) return null;
    const value = JSON.parse(raw);
    if (value && typeof value === "object" && "previous" in value) {
      if (Object.keys(value).length !== 2) return "unavailable";
      const previous = validate(value.previous);
      const latest = validate(value.latest);
      if (previous.requestId === latest.requestId) return "unavailable";
      return { previous, latest };
    }
    return validate(value);
  } catch {
    return "unavailable";
  }
}

/** Ignore late replies if the tab has moved to a different submission. */
export function matchesRunSession(expected: RunSession): boolean {
  return JSON.stringify(readRunSession()) === JSON.stringify(expected);
}

/** Never overwrite a different attempt or send without verifying the stored value. */
export function replaceRunSession(previous: RunSession, next: RunSession): boolean {
  try {
    if (!matchesRunSession(previous)) return false;
    if (next === null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, JSON.stringify(next));
    return matchesRunSession(next);
  } catch {
    return false;
  }
}
