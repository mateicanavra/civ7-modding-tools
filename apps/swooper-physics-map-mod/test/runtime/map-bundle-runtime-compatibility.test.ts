import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MockAdapter } from "@civ7/adapter/testing";
import { inspectGeneratedFilePlan } from "@civ7/plugin-files/generated-file-plan";
import { catalogInstallPlan } from "@civ7/studio-run-workspace";
import { buildSwooperCatalogModFilePlan } from "@swooper/map-realization";
import { projectSwooperMapConfigCatalog } from "@swooper/swooper-physics/authoring";
import { build } from "esbuild";

const outputRoot = join(import.meta.dir, "..", "..", "dist", "mod");

function sha256(content: string | Uint8Array) {
  return createHash("sha256").update(content).digest("hex");
}

describe("built map runtime compatibility", () => {
  test("ships the complete catalog plan and its release inventory", async () => {
    const configs = projectSwooperMapConfigCatalog();
    const plan = buildSwooperCatalogModFilePlan({ configs });
    expect(await inspectGeneratedFilePlan(plan, { outputRoot })).toEqual({ kind: "current" });
    const inventory = JSON.parse(readFileSync(`${outputRoot}.json`, "utf8"));
    expect(catalogInstallPlan(inventory, null).expectedFiles).toEqual(
      plan.files.map(({ relativePath, content }) => ({
        path: relativePath,
        sha256: sha256(content),
      }))
    );
  });

  test("ships the qualified program under every registered map with only Civ7 imports", async () => {
    const renderer = new URL(import.meta.resolve("@swooper/map-realization"));
    const receipt = new URL("./program.json", renderer);
    const { programSha256, rendererSha256 } = JSON.parse(readFileSync(receipt, "utf8"));
    expect(sha256(readFileSync(renderer))).toBe(rendererSha256);
    const modInfo = readFileSync(join(outputRoot, "swooper-maps.modinfo"), "utf8");
    const paths = Array.from(
      modInfo.matchAll(/<Item>(maps\/[^<]+\.js)<\/Item>/g),
      (match) => match[1]
    );
    const configs = projectSwooperMapConfigCatalog();
    expect(paths.length, "maps listed in swooper-maps.modinfo").toBeGreaterThan(0);
    expect(paths).toEqual(configs.map(({ canonicalConfig }) => `maps/${canonicalConfig.id}.js`));

    const recordElevation = /\bthis\.calls\.setElevation\.push\s*\(/;
    expect(MockAdapter.prototype.setElevation.toString()).toMatch(recordElevation);
    for (const path of paths) {
      const source = readFileSync(join(outputRoot, path), "utf8");
      // Parse the full script. A quoted config value can resemble an import or recorder call.
      const parsed = await build({
        stdin: { contents: source, loader: "js", sourcefile: path },
        bundle: true,
        external: ["*"],
        format: "esm",
        platform: "neutral",
        write: false,
        metafile: true,
        logLevel: "silent",
      });
      const imports = Object.values(parsed.metafile.inputs).flatMap((input) => input.imports);
      expect(imports.length, path).toBeGreaterThan(0);
      for (const entry of imports) {
        expect(entry.kind, path).toBe("import-statement");
        expect(entry.path, path).toMatch(/^\/base-standard\/(maps|scripts)\/[a-z0-9-]+\.js$/);
      }

      const boundary = source.indexOf("\n");
      expect(boundary, path).toBeGreaterThan(0);
      const program = source.slice(boundary + 1);
      expect(sha256(program), path).toBe(programSha256);
      expect(program, path).not.toMatch(recordElevation);
      expect(program, path).not.toContain("DEFAULT_PLOT_EFFECT_TYPES");
    }
  }, 30_000);
});
