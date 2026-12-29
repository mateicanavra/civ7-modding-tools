import { createHash } from "node:crypto";
import type { VizBinarySlot } from "@civ7/mapgen-viz";

const dumpPath = /^data\/slot-([a-f0-9]{64})__sha256-([a-f0-9]{64})\.bin$/;

function slotDigest(
  layerKey: string,
  kind: VizBinarySlot["kind"],
  fieldKey: string | null
): string {
  return createHash("sha256")
    .update(JSON.stringify([layerKey, kind, fieldKey]))
    .digest("hex");
}

function payloadDigest(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** Bind a bounded dump filename to its logical slot and the exact bytes written. */
export function binaryPath(slot: VizBinarySlot): string {
  const fieldKey = slot.kind === "grid-field-values" ? slot.fieldKey : null;
  const identity = slotDigest(slot.layerKey, slot.kind, fieldKey);
  return `data/slot-${identity}__sha256-${payloadDigest(slot.bytes)}.bin`;
}

/** Only the dump writer's exact path form declares a slot and payload digest. */
export function assertGridBinaryPath(path: string, layerKey: string, bytes: Uint8Array): void {
  const match = dumpPath.exec(path);
  if (!match) return;
  if (match[1] !== slotDigest(layerKey, "grid-values", null)) {
    throw new TypeError(`Grid layer "${layerKey}" has a mismatched binary slot.`);
  }
  if (match[2] !== payloadDigest(bytes)) {
    throw new TypeError(`Grid layer "${layerKey}" has a mismatched payload digest.`);
  }
}
