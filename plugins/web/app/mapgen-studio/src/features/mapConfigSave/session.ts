import { snapshotMapConfigEnvelope } from "@civ7/mapgen-config";
import { isPlainObject } from "../configAuthoring/canonicalConfig";
import type { SaveSubmission } from "./api";

// A draft can move between tabs. A submission belongs to the tab that sent it.
const key = "mapgen-studio.save-deploy.v1";
export type SaveSession = SaveSubmission | "save-as-only" | "unavailable" | null;

function restore(value: unknown): SaveSession {
  if (value === "save-as-only") return value;
  if (!isPlainObject(value)) return "unavailable";
  const { requestId, origin, canonicalConfig, intent, startingCopy } = value;
  if (
    typeof requestId !== "string" ||
    !/^studio-save-deploy-[a-z0-9-]+$/i.test(requestId) ||
    !isPlainObject(origin) ||
    typeof origin.serverInstanceId !== "string" ||
    !origin.serverInstanceId ||
    typeof origin.serverStartedAt !== "string" ||
    !origin.serverStartedAt
  )
    return "unavailable";

  // The original map is evidence for a lookup, not input to today's recipe.
  const map = snapshotMapConfigEnvelope(canonicalConfig);
  if (!map || Object.keys(origin).length !== 2) return "unavailable";
  const submission = {
    requestId,
    origin: { serverInstanceId: origin.serverInstanceId, serverStartedAt: origin.serverStartedAt },
    canonicalConfig: map,
  };
  if (intent === "create" && Object.keys(value).length === 4) return { ...submission, intent };
  if (
    intent === "current" &&
    Object.keys(value).length === 5 &&
    isPlainObject(startingCopy) &&
    Object.keys(startingCopy).length === 2 &&
    typeof startingCopy.digest === "string" &&
    /^[a-f0-9]{64}$/.test(startingCopy.digest) &&
    typeof startingCopy.mustExist === "boolean"
  ) {
    return {
      ...submission,
      intent,
      startingCopy: { digest: startingCopy.digest, mustExist: startingCopy.mustExist },
    };
  }
  return "unavailable";
}

function parse(raw: string | null): SaveSession {
  try {
    return raw === null ? null : restore(JSON.parse(raw));
  } catch {
    return "unavailable";
  }
}

/** Only a cleanly absent entry is an ordinary reload. Never infer a receipt from the draft. */
export function readSaveSession(): SaveSession {
  try {
    return parse(window.sessionStorage.getItem(key));
  } catch {
    return "unavailable";
  }
}

/** Refuse to erase a later submission or dispatch without a recoverable record. */
export function replaceSaveSession(
  previous: SaveSession,
  next: Exclude<SaveSession, "unavailable">
): boolean {
  try {
    const storage = window.sessionStorage;
    const current = parse(storage.getItem(key));
    if (current !== previous && JSON.stringify(current) !== JSON.stringify(previous)) return false;
    const raw = next === null ? null : JSON.stringify(next);
    if (raw === null) storage.removeItem(key);
    else storage.setItem(key, raw);
    return storage.getItem(key) === raw;
  } catch {
    return false;
  }
}
