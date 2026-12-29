#!/usr/bin/env node
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// No writes or build orchestration. The qualification runner owns the isolated checkout.
const [, , mode, ...extra] = process.argv;
assert.equal(extra.length, 0);
const input = readFileSync(0, "utf8");

if (mode === "mutate" || mode === "restore") {
  const baseline = "const PLATE_COUNT_CLAMP_MIN = 2;";
  const changed = "const PLATE_COUNT_CLAMP_MIN = 3;";
  const [from, to] = mode === "mutate" ? [baseline, changed] : [changed, baseline];
  assert.equal(input.split(from).length, 2, "Expected exactly one mesh clamp declaration");
  assert(!input.includes(to), "Target declaration already present");
  assert.equal(
    input.split("Math.max(PLATE_COUNT_CLAMP_MIN, config.plateCount | 0)").length,
    2,
    "Expected the jittered Delaunay normalization site"
  );
  process.stdout.write(input.replace(from, to));
} else if (mode === "verify") {
  const phases = JSON.parse(input);
  assert(Array.isArray(phases) && phases.length === 3, "Expected baseline, changed, restored");
  const [before, changed, restored] = phases;
  for (const phase of phases) {
    for (const field of [
      "standardSha256",
      "programSha256",
      "rendererSha256",
      "schemaSha256",
      "catalogProgramSha256",
      "runProgramSha256",
    ]) {
      assert.equal(typeof phase[field], "string", field);
      assert.match(phase[field], /^[0-9a-f]{64}$/, field);
    }
    assert.equal(phase.catalogProgramSha256, phase.programSha256, "stale catalog");
    assert.equal(phase.runProgramSha256, phase.programSha256, "stale Run");
    assert.equal(phase.schemaSha256, before.schemaSha256, "schema changed");
  }
  for (const field of ["standardSha256", "programSha256", "rendererSha256"]) {
    assert.notEqual(before[field], changed[field], `stale ${field}`);
    assert.equal(before[field], restored[field], `failed to restore ${field}`);
  }
} else {
  throw new Error("Usage: implementation.mjs mutate|restore|verify < input");
}
