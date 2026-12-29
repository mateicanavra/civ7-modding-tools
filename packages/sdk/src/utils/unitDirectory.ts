import { Buffer } from "node:buffer";

/** Unit definitions and bindings must agree even when built independently. */
export function unitDirectory(unitType: string): string {
  // Preserve every separator. The reserved "_" prefix keeps other IDs out of that namespace.
  const directory = /^UNIT_[A-Z0-9_]+$/.test(unitType)
    ? unitType.slice("UNIT_".length).toLowerCase().replaceAll("_", "-")
    : `_${Buffer.from(unitType).toString("hex")}`;
  return `/units/${directory}/`;
}
