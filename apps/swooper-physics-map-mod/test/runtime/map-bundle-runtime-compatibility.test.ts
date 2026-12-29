import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MockAdapter } from "@civ7/adapter/testing";
import { expectCiv7MapScriptCompatibility } from "./civ7-map-script-compatibility.fixture";

const repoRoot = join(import.meta.dir, "..", "..");
const mapOutputDir = join(repoRoot, "dist", "mod", "maps");
const modInfoPath = join(repoRoot, "dist", "mod", "swooper-maps.modinfo");

function listedModMapFiles(): string[] {
  const modInfo = readFileSync(modInfoPath, "utf8");
  const files = Array.from(
    modInfo.matchAll(/<Item>maps\/([^<]+\.js)<\/Item>/g),
    (match) => match[1]!
  ).sort();
  expect(files.length, "maps listed in swooper-maps.modinfo").toBeGreaterThan(0);
  return files;
}

describe("built map runtime compatibility", () => {
  test("emits every shipped map within Civ7's loader and syntax contract", async () => {
    const mapFiles = listedModMapFiles();

    for (const mapFile of mapFiles) {
      await expectCiv7MapScriptCompatibility(
        readFileSync(join(mapOutputDir, mapFile), "utf8"),
        mapFile
      );
    }
  }, 30_000);

  test("excludes the adapter call recorder from every shipped map", () => {
    const recordElevation = /\bthis\.calls\.setElevation\.push\s*\(/;
    expect(MockAdapter.prototype.setElevation.toString()).toMatch(recordElevation);
    for (const mapFile of listedModMapFiles()) {
      const mapScript = readFileSync(join(mapOutputDir, mapFile), "utf8");
      expect(mapScript, mapFile).not.toMatch(recordElevation);
    }
  });

  test("excludes local simulation plot effect defaults from shipped maps", () => {
    for (const mapFile of listedModMapFiles()) {
      const mapScript = readFileSync(join(mapOutputDir, mapFile), "utf8");
      expect(mapScript, mapFile).not.toContain("DEFAULT_PLOT_EFFECT_TYPES");
    }
  });
});
