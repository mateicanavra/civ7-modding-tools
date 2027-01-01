import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { buildSwooperCatalogModFilePlan, mapHosts } from "@civ7/map-realization";
import {
  applyGeneratedFilePlan,
  type GeneratedFilePlan,
} from "@civ7/plugin-files/generated-file-plan";
import { tryAcquireInstallation } from "@civ7/plugin-mods";
import {
  buildStudioRunGenerationManifest,
  buildStudioRunGenerationManifestPayload,
  catalogInstallPlan,
  runCorrelationForManifest,
} from "@civ7/studio-run-workspace";
import { projectSwooperMapConfigCatalog } from "@swooper/swooper-physics/authoring";
import {
  admitStandardMapConfig,
  type StandardMapConfigEnvelope,
} from "@swooper/swooper-physics/standard/map-config";
import { XMLParser, XMLValidator } from "fast-xml-parser";
import { controllerPlan } from "./draft-controller.js";
import { checkProgram, controllerHazards, exerciseInstalledScript } from "./installed-script.js";

const workspace = resolve(import.meta.dir, "../../../..");
const adapter = join(workspace, "apps/civ7-daemon/dist/src/runtime/adapters/map-realization.js");
const renderer = join(workspace, "packages/map-realization/dist/index.js");
const standard = join(workspace, "packages/swooper-physics/dist/recipes/standard.js");
const stableFolder = "mod-swooper-maps";
const runFolder = "civ7-controller";
const script = "maps/studio-run.js";
const configPath = "config/config.xml";
const textPath = "text/en_us/MapText.xml";
const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

// An import alone can resolve to a TS sibling under Bun. Require the actual build outputs.
for (const file of [adapter, renderer, standard]) {
  assert(lstatSync(file).isFile());
  assert.equal(realpathSync(file), file);
}
assert.equal(Bun.resolveSync("@civ7/map-realization", dirname(adapter)), renderer);
assert.equal(Bun.resolveSync("@swooper/swooper-physics/standard", dirname(renderer)), standard);
const receipt = JSON.parse(readFileSync(join(dirname(renderer), "program.json"), "utf8"));
assert.equal(sha(readFileSync(renderer)), receipt.rendererSha256);
assert.equal(sha(readFileSync(standard)), receipt.standardSha256);
assert.match(receipt.programSha256, /^[a-f0-9]{64}$/);
const { createMapRealization }: typeof import("../../src/runtime/adapters/map-realization.js") =
  await import(adapter);

function expectedTree(plan: GeneratedFilePlan) {
  const files = new Map<string, Buffer>();
  for (const { relativePath, content } of plan.files) {
    assert(!files.has(relativePath));
    files.set(
      relativePath,
      typeof content === "string" ? Buffer.from(content, "utf8") : Buffer.from(content)
    );
  }
  return files;
}

type Tree = ReturnType<typeof expectedTree>;

function inventory(tree: Tree) {
  return [...tree.keys()].sort().map((path) => {
    const bytes = tree.get(path)!;
    return { path, sizeBytes: bytes.length, sha256: sha(bytes) };
  });
}

function checkTree(root: string, expected: Tree) {
  const actual = new Map<string, Buffer>();
  const identity: bigint[] = [];
  function visit(path: string) {
    const file = join(root, path);
    const stat = lstatSync(file, { bigint: true });
    identity.push(stat.dev, stat.ino, stat.mtimeNs);
    if (stat.isDirectory()) {
      const children = readdirSync(file).sort();
      assert(children.length, "Unexpected empty directory " + path);
      for (const child of children) visit(path ? path + "/" + child : child);
    } else {
      assert(stat.isFile() && stat.nlink === 1n, path);
      actual.set(path, readFileSync(file));
    }
  }
  visit("");
  assert.deepEqual(inventory(actual), inventory(expected));
  for (const [path, bytes] of actual) assert(bytes.equals(expected.get(path)!), path);
  return identity;
}

function checkLoader(root: string, catalog?: readonly StandardMapConfigEnvelope[]) {
  const studio = catalog === undefined;
  const configs = catalog ?? [
    {
      id: "studio-run",
      name: "Studio Map",
      description: "Play the latest map sent from Studio. Starts with Swooper Earthlike.",
      sortIndex: 504,
    },
  ];
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@",
    parseTagValue: false,
    isArray: (name) => ["Row", "ActionGroup", "Item"].includes(name),
  });
  function xml(path: string) {
    const text = readFileSync(join(root, path), "utf8");
    assert.equal(XMLValidator.validate(text), true, path);
    return parser.parse(text);
  }
  const id = studio ? runFolder : "swooper-maps";
  const scripts = configs.map((config) => (studio ? script : "maps/" + config.id + ".js"));
  const mod = xml(id + ".modinfo").Mod;
  assert.equal(mod["@id"], id);
  assert.equal(mod["@xmlns"], "ModInfo");
  if (studio) {
    // Check the loader independently from the file plan, including both UI roles.
    const groups = mod.ActionGroups.ActionGroup as Array<{
      "@scope": string;
      Actions: Record<string, { Item: string[] }>;
    }>;
    const items = (scope: string, action: string) =>
      groups
        .filter((group) => group["@scope"] === scope)
        .flatMap((group) => group.Actions[action]?.Item ?? []);
    for (const scope of ["shell", "game"]) {
      assert.deepEqual(items(scope, "UIScripts"), ["ui/" + scope + ".js"]);
      assert(items(scope, "UpdateText").includes(textPath));
    }
    assert.deepEqual(items("game", "ImportFiles"), [script]);
    assert.deepEqual(items("game", "UpdateDatabase"), ["data/biome-hazards.xml"]);
    assert(items("shell", "UpdateDatabase").includes(configPath));
    assert(!JSON.stringify(mod.Dependencies ?? {}).includes("swooper-maps"));
  } else {
    assert.equal(mod.Properties.Name, "LOC_MODULE_SWOOPER_MAPS_NAME");
    assert.deepEqual(mod.Dependencies.Mod, {
      "@id": "base-standard",
      "@title": "LOC_MODULE_BASE_STANDARD_NAME",
    });
    const criteria = "always";
    assert.deepEqual(mod.ActionCriteria.Criteria, { "@id": criteria, AlwaysMet: "" });
    const UpdateText = { Item: [textPath] };
    assert.deepEqual(mod.ActionGroups.ActionGroup, [
      {
        "@id": "game-" + id,
        "@scope": "game",
        "@criteria": criteria,
        Actions: {
          UpdateText,
          ImportFiles: { Item: scripts },
          UpdateDatabase: { Item: ["data/biome-hazards.xml"] },
        },
      },
      {
        "@id": "shell-" + id,
        "@scope": "shell",
        "@criteria": criteria,
        Actions: { UpdateDatabase: { Item: [configPath] }, UpdateText },
      },
    ]);
  }
  const rows = xml(configPath).Database.Maps.Row;
  const text = xml(textPath).Database.EnglishText.Row as { "@Tag": string; Text: string }[];
  assert.equal(rows.length, configs.length);
  const effects = xml("data/biome-hazards.xml").Database.PlotEffects.Row as Array<{
    "@PlotEffectType": string;
    "@Name": string;
  }>;
  const keys = studio ? Object.values(controllerHazards) : Object.keys(controllerHazards);
  assert.deepEqual(effects.map((row) => row["@PlotEffectType"]).sort(), keys.sort());
  if (studio) {
    for (const effect of effects) {
      const tag = "LOC_" + effect["@PlotEffectType"] + "_NAME";
      assert.equal(effect["@Name"], tag);
      assert.equal(text.filter((row) => row["@Tag"] === tag && row.Text).length, 1);
    }
  }
  for (const [index, config] of configs.entries()) {
    const tag = studio
      ? "LOC_CIV7_CONTROLLER_STUDIO_MAP"
      : "LOC_MAP_" + config.id.toUpperCase().replaceAll("-", "_");
    const Name = tag + "_NAME";
    const Description = tag + "_DESCRIPTION";
    assert.deepEqual(rows[index], {
      "@File": "{" + id + "}/" + scripts[index],
      "@Name": Name,
      "@Description": Description,
      "@SortIndex": String(config.sortIndex),
    });
    for (const [Tag, Text] of [
      [Name, config.name],
      [Description, config.description],
    ]) {
      assert.deepEqual(
        text.filter((row) => row["@Tag"] === Tag),
        [{ "@Tag": Tag, Text }]
      );
    }
  }
}

async function qualify(root: string, catalog?: string) {
  const mods = join(root, "Mods");
  const stable = join(mods, stableFolder);
  const installed = join(mods, runFolder);
  const workspaceRoot = join(root, "requests");
  mkdirSync(mods);
  const configs = projectSwooperMapConfigCatalog();
  const catalogPlan = buildSwooperCatalogModFilePlan({ configs });
  const catalogFiles = expectedTree(catalogPlan);
  const inputDir = catalog ? resolve(catalog) : join(root, "catalog");
  // The ordinary daemon test needs no release app. Joint qualification consumes its exact output.
  if (!catalog) await applyGeneratedFilePlan(catalogPlan, { outputRoot: inputDir });
  checkTree(inputDir, catalogFiles);
  const selection = catalog
    ? catalogInstallPlan(JSON.parse(readFileSync(inputDir + ".json", "utf8")), null)
    : { modId: stableFolder, expectedFiles: inventory(catalogFiles) };
  const claim = tryAcquireInstallation(mods);
  assert(claim);
  try {
    assert.equal(claim.deploy({ inputDir, ...selection }).targetDir, stable);
    claim.assertOwned();
  } finally {
    claim.release();
  }
  const original = checkTree(stable, catalogFiles);
  checkLoader(
    stable,
    configs.map((entry) => entry.canonicalConfig)
  );
  const earth = configs.find(
    (entry) => entry.canonicalConfig.id === "swooper-earthlike"
  )?.canonicalConfig;
  assert(earth);
  const seeds = { seed: 1234, gameSeed: -1234 };
  let catalogProgramSha256: string | undefined;
  let catalogPlanFingerprint: string | undefined;
  for (const { canonicalConfig } of configs) {
    const code = readFileSync(join(stable, "maps", canonicalConfig.id + ".js"), "utf8");
    const measured = checkProgram(code, canonicalConfig, receipt.programSha256);
    if (canonicalConfig.id === earth.id) {
      catalogProgramSha256 = measured;
      catalogPlanFingerprint = await exerciseInstalledScript(code, earth, seeds);
    }
  }
  assert(catalogProgramSha256);

  const starterPlan = controllerPlan();
  const starter = expectedTree(starterPlan);
  await applyGeneratedFilePlan(starterPlan, { outputRoot: installed });
  checkTree(installed, starter);
  checkLoader(installed);
  // Byte comparisons alone would miss replacement of the entire Controller.
  function immutableFiles() {
    return [...starter.keys()]
      .filter((path) => path !== script)
      .map((path) => {
        const { dev, ino, mtimeNs } = lstatSync(join(installed, path), { bigint: true });
        return { path, dev, ino, mtimeNs };
      });
  }
  const originals = immutableFiles();
  const starterCode = readFileSync(join(installed, script), "utf8");
  assert.notEqual(
    sha(Buffer.from(starterCode)),
    sha(catalogFiles.get("maps/swooper-earthlike.js")!)
  );
  checkProgram(starterCode, earth, receipt.programSha256, "starter");
  assert.equal(await exerciseInstalledScript(starterCode, earth, seeds), catalogPlanFingerprint);

  const records = new Map<string, string>();
  async function install(
    requestId: string,
    canonicalConfig: StandardMapConfigEnvelope,
    refusal?: { previous: Tree; fault: "starter" | "forged-script" | "redirected-row" }
  ) {
    const launchEnvelope = {
      ...seeds,
      worldSettings: { mapSize: "MAPSIZE_TINY" },
      setupConfig: {
        gameOptions: {},
        mapOptions: {},
        playerOptions: [{ playerId: 0, options: {} }],
      },
      canonicalConfig,
    };
    const input = { requestId, launchEnvelope };
    const manifest = buildStudioRunGenerationManifest(
      buildStudioRunGenerationManifestPayload(input)
    );
    const correlation = runCorrelationForManifest(manifest);
    const host = mapHosts.find(({ recipeId }) => recipeId === canonicalConfig.recipe);
    assert(host);
    const files = expectedTree(host.draft.plan(manifest));
    assert.deepEqual([...files.keys()], [script]);
    const scriptDigest = sha(files.get(script)!);
    const expectedInstall = new Map(starter);
    expectedInstall.set(script, files.get(script)!);
    const installation = tryAcquireInstallation(mods);
    assert(installation);
    const signal = new AbortController().signal;
    try {
      const ports = createMapRealization({ repoRoot: root, workspaceRoot, installation });
      assert.equal(await ports.checkDraftRegistration(launchEnvelope), "ready");
      const reference = await ports.writeManifest(input, signal);
      assert.deepEqual(reference.correlation, correlation);
      assert.equal(reference.path, join(workspaceRoot, requestId, "generation-manifest.json"));
      const text = readFileSync(reference.path, "utf8");
      assert.deepEqual(JSON.parse(text), manifest);
      records.set(reference.path, text);
      const generated = await ports.generate(reference, signal);
      const stage = generated.generatedModRoot;
      assert.equal(stage, join(workspaceRoot, requestId, "generated-mod"));
      assert.equal(generated.generatedModFileCount, 1);
      assert.equal(generated.generatedModDigest, scriptDigest);
      checkTree(stage, files);
      let promotions = 0;
      const deploy = () =>
        ports.deployTemporary(generated, signal, () => {
          promotions++;
        });

      async function cleanup() {
        await generated.cleanup();
        assert.equal(lstatSync(stage, { throwIfNoEntry: false }), undefined);
        for (const [path, bytes] of records) assert.equal(readFileSync(path, "utf8"), bytes);
        assert.deepEqual(checkTree(stable, catalogFiles), original);
      }

      if (refusal) {
        // A refused attempt consumes this generation too. Restore bytes solely for cleanup.
        const { previous, fault } = refusal;
        const path = fault === "redirected-row" ? configPath : script;
        let content = previous.get(script)!.toString("utf8");
        if (fault === "forged-script") {
          content =
            "// Civ7 run manifest: " +
            correlation.generationManifestDigest +
            "\n// " +
            JSON.stringify(correlation) +
            "\n" +
            content.slice(content.indexOf("\n") + 1);
        } else if (fault === "redirected-row") {
          mkdirSync(join(stage, "config"));
          content = starter.get(configPath)!.toString("utf8").replace(script, "maps/elsewhere.js");
        }
        const before = checkTree(installed, previous);
        const target = join(stage, path);
        assert.notEqual(content, files.get(path)?.toString("utf8"));
        writeFileSync(target, content);
        await assert.rejects(deploy(), /Run files changed from the admitted plan/);
        assert.equal(promotions, 0);
        assert.deepEqual(checkTree(installed, previous), before);
        if (fault === "redirected-row") rmSync(join(stage, "config"), { recursive: true });
        else writeFileSync(target, files.get(path)!);
        checkTree(stage, files);
        await cleanup();
        assert.deepEqual(checkTree(installed, previous), before);
        installation.assertOwned();
        return null;
      }
      const deployed = await deploy();
      assert.equal(promotions, 1);
      assert.equal(deployed.deployedModId, runFolder);
      assert.equal(deployed.deployedModDigest, scriptDigest);
      assert.deepEqual(deployed.correlation, correlation);
      const material = deployed.materialization;
      assert.equal(material.mapScript, "{" + runFolder + "}/" + script);
      assert.equal(material.mapRowId, "MAP_STUDIO_RUN");
      assert.equal(material.generatedModDigest, scriptDigest);
      assert.equal(material.generatedModFileCount, 1);
      for (const [dir, evidence] of [
        [stage, material.localModScript],
        [installed, material.deployedModScript],
      ] as const) {
        assert.equal(evidence?.path, join(dir, script));
        assert.equal(evidence?.sizeBytes, files.get(script)!.length);
        assert.equal(evidence?.sha256, sha(files.get(script)!));
      }
      checkTree(installed, expectedInstall);
      assert.deepEqual(immutableFiles(), originals);
      checkLoader(installed);
      const code = readFileSync(join(installed, script), "utf8");
      const run = { correlation, seed: launchEnvelope.seed, gameSeed: launchEnvelope.gameSeed };
      const runProgramSha256 = checkProgram(code, canonicalConfig, receipt.programSha256, run);
      const fingerprint = await exerciseInstalledScript(code, canonicalConfig, run);
      await cleanup();
      checkTree(installed, expectedInstall);
      assert.deepEqual(immutableFiles(), originals);
      installation.assertOwned();
      return {
        correlation,
        inventory: inventory(expectedInstall),
        files: expectedInstall,
        fingerprint,
        runProgramSha256,
      };
    } finally {
      installation.release();
    }
  }

  const draft = admitStandardMapConfig({
    ...earth,
    name: 'East "A" & <B> 🌍',
    description: 'Literal \\n, </script>, ` + ${42}, " ); throw Error(); //\nNext line\u2028end',
  });
  assert.equal(
    await install("starter-substitution", earth, { previous: starter, fault: "starter" }),
    null
  );
  const a = await install("installed-a", draft);
  assert(a);
  // Renaming the Earthlike draft changes the envelope but preserves its calculation.
  assert.deepEqual(draft.config, earth.config);
  assert.equal(a.fingerprint, catalogPlanFingerprint);
  assert.deepEqual(
    a.inventory
      .filter((file) => file.sha256 !== sha(starter.get(file.path)!))
      .map((file) => file.path),
    [script]
  );
  assert.equal(
    await install("forged-script", draft, { previous: a.files, fault: "forged-script" }),
    null
  );
  assert.equal(
    await install("redirected-row", draft, { previous: a.files, fault: "redirected-row" }),
    null
  );
  const b = await install("installed-b", draft);
  assert(b);
  assert.equal(a.correlation.canonicalConfigDigest, b.correlation.canonicalConfigDigest);
  assert.equal(a.correlation.launchEnvelopeDigest, b.correlation.launchEnvelopeDigest);
  assert.equal(a.fingerprint, b.fingerprint);
  for (const key of ["requestId", "runArtifactId", "generationManifestDigest"] as const) {
    assert.notEqual(a.correlation[key], b.correlation[key]);
  }
  assert.deepEqual(
    a.inventory.filter((f, i) => f.sha256 !== b.inventory[i].sha256).map((f) => f.path),
    [script]
  );

  const edited = JSON.parse(JSON.stringify(draft));
  edited.config["foundation-mantle"].mesh.computeMesh.config.plateCount++;
  const c = await install("installed-c", admitStandardMapConfig(edited));
  assert(c);
  assert.notEqual(b.correlation.canonicalConfigDigest, c.correlation.canonicalConfigDigest);
  assert.notEqual(b.correlation.launchEnvelopeDigest, c.correlation.launchEnvelopeDigest);
  assert.notEqual(b.fingerprint, c.fingerprint);
  assert.deepEqual(readdirSync(mods).sort(), [stableFolder, runFolder].sort());
  return { catalogProgramSha256, runProgramSha256: b.runProgramSha256 };
}

const { values } = parseArgs({ options: { catalog: { type: "string" } } });
if (values.catalog !== undefined) assert(values.catalog.length);
const root = realpathSync(mkdtempSync(join(tmpdir(), "installed-program-")));
try {
  const measured = await qualify(root, values.catalog);
  const schemaSha256 = sha(readFileSync(join(dirname(standard), "standard.schema.json")));
  console.log(
    JSON.stringify({
      catalog: values.catalog ? "release" : "fixture",
      ...receipt,
      schemaSha256,
      ...measured,
    })
  );
} finally {
  rmSync(root, { recursive: true, force: true });
}
