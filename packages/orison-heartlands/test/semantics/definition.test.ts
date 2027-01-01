import { expect, test } from "bun:test";
import { createHeadlessAdapter } from "@civ7/adapter";
import { getCiv7StandardMapSizePreset } from "@civ7/map-policy";
import { admitMapSetup, createLabelRng } from "@civ7/mapgen-core";
import type { Proposal } from "@civ7/mapgen-game";
import { studioDraftSetup } from "@civ7/mapgen-game/setup";
import definition from "@civ7/orison-heartlands";
import { mapCatalogEntry as entry, heartlandsRelease } from "@civ7/orison-heartlands/catalog";
import { heartlandsRecipeDag } from "@civ7/orison-heartlands/dag";
import { atlas, forecast, preview } from "@civ7/orison-heartlands/forecast";
import { heartlands, pin, presets } from "@civ7/orison-heartlands/recipe";
import { controls, id, latitudeBounds } from "@civ7/orison-heartlands/settings";
import study from "@civ7/orison-heartlands/study";

const large = getCiv7StandardMapSizePreset("MAPSIZE_LARGE");
const setup = admitMapSetup({ mapSeed: -315697329, dimensions: large.dimensions, latitudeBounds });

function adapter() {
  return createHeadlessAdapter({
    dimensions: large.dimensions,
    mapInfo: large.mapInfo,
    mapSizeId: large.id,
    aliveMajorPlayerIds: Array.from({ length: large.defaultPlayers }, (_, i) => i),
    rng: createLabelRng(setup.mapSeed),
  });
}

test("editor controls and playable presets share the admitted recipe defaults", () => {
  expect(id).toBe("orison-heartlands");
  expect(heartlands.id).toBe(id);
  expect(heartlandsRecipeDag).toEqual(heartlands.graph());
  expect(heartlands.defaults).toEqual({
    sea: 0.38,
    compression: 1.12,
    tropicalVapor: 1.18,
    recovery: 1,
    anchor: "auto",
  });
  expect(Object.keys(controls).sort()).toEqual(["compression", "recovery", "sea", "tropicalVapor"]);
  for (const [name, control] of Object.entries(controls)) {
    expect(heartlands.schema.properties[name]).toMatchObject(control);
    expect(() =>
      heartlands.admit({ ...heartlands.defaults, [name]: control.minimum - 0.01 })
    ).toThrow();
    expect(() =>
      heartlands.admit({ ...heartlands.defaults, [name]: control.maximum + 0.01 })
    ).toThrow();
  }
  const saved = definition.preset();
  expect(saved.config).toEqual(heartlands.defaults);
  for (const config of Object.values(presets)) {
    expect(definition.select({ ...saved, config }).id).toBe(id);
  }
  const edits = { tropicalVapor: 1.36, recovery: 1.15 };
  expect(presets.monsoon).toEqual({ ...heartlands.defaults, ...edits });
  expect(heartlands.resolve(edits)).toEqual(presets.monsoon);
  expect(definition.preset({}, edits).config).toEqual(presets.monsoon);
  expect(() => heartlands.admit(edits)).toThrow();
  const anchor = pin(setup, heartlands.defaults);
  const held = definition.preset({}, { sea: 0.6, anchor: { referenceSea: 0 } });
  expect(definition.select(JSON.parse(JSON.stringify(held))).envelope.config).toEqual(held.config);
  expect(pin(setup, heartlands.admit(held.config))).toEqual(pin(setup, { sea: 0 }));
  for (const invalid of [{ referenceSea: 2 }, { referenceSea: 0, candidate: 0 }, {}, 0, null]) {
    expect(() =>
      definition.select({ ...saved, config: { ...saved.config, anchor: invalid } })
    ).toThrow();
  }
  expect(() => definition.preset({}, { anchor })).toThrow(/continental pin/i);
  expect(() => definition.select({ ...saved, config: edits })).toThrow();
  expect(() => definition.select({ ...saved, config: { ...heartlands.defaults, anchor } })).toThrow(
    /continental pin/i
  );
  expect(() => definition.select({ ...saved, recipe: "standard" })).toThrow();
});

test("Explore reads completed cells and adds only forecast resources and founders", async () => {
  const engine = adapter();
  const layers: unknown[] = [];
  const world = await heartlands.compile(setup).runAsync(engine, {
    facets: {
      viz(projections) {
        layers.push(...projections);
      },
    },
  });
  expect(layers).toContainEqual(
    expect.objectContaining({
      dataTypeKey: "heartlands.sediment",
      meta: {
        label: "Sediment",
        palette: {
          kind: "continuous",
          stops: [
            [238, 231, 204, 255],
            [156, 73, 35, 255],
          ],
        },
      },
      field: {
        format: "f32",
        values: world.catchments.sediment,
        valueSpec: { scale: "symlog", domain: { kind: "explicit", min: 0, max: Math.expm1(4) } },
      },
    })
  );
  const base = atlas(setup, world);
  expect(base.founders).toEqual([]);
  expect(base.cells.every((cell) => cell.resource === undefined)).toBe(true);
  expect(base.cells).toHaveLength(96 * 60);
  expect(base.wrap).toBe(true);

  const estimate = preview(setup, world);
  expect(forecast.goods).toHaveLength(32);
  expect(forecast.goods.find((row) => row.name === "RESOURCE_SILVER")?.minimum).toBe(3);
  expect(estimate.placed.size).toBe(342);
  const view = atlas(setup, world, estimate);
  expect(view.founders).toHaveLength(10);
  expect(view.founders[0]).toEqual({ index: 2598 });
  expect(view.cells[1070]).toMatchObject({
    resource: "flax",
    district: "grove",
    power: 180,
    river: 1,
    to: 974,
    rainModel: 99,
  });
  expect(
    view.cells.every(
      (cell, i) =>
        cell.rainModel === world.chart.rain[i] &&
        cell.river === world.rivers.channel[i] &&
        cell.to === (cell.river ? world.rivers.receiver[i] : undefined) &&
        cell.power === world.districts[cell.district][i]
    )
  ).toBe(true);
  expect(engine.readExecutionEvidence().unavailable).toEqual([]);
}, 30000);

test("the playable definition proposes the modeled plot and downstream edges", () => {
  const product = definition.select();
  expect(product.id).toBe(id);
  expect(product.latitudeBounds).toEqual(latitudeBounds);
  const selectedStudy = study.select(product.envelope);
  expect(selectedStudy.recipe).toBe(product.recipe);
  expect(product.inspection).toBeUndefined();
  expect(selectedStudy.inspection).toBeFunction();
  const program = product.compile(setup);
  expect(selectedStudy.compile(setup).inspect()).toEqual(program.inspect());
  expect(program.inspect()).toEqual(heartlands.compile(setup).inspect());
  const proposals: Proposal[] = [];
  const world = program.run(adapter(), {
    applyEffect(value) {
      proposals.push(value);
    },
  });
  expect(proposals).toHaveLength(1);
  const proposal = proposals[0]!;
  expect(proposal.cell(1070).rain).toBe(world.chart.rain[1070]);
  expect(world.rivers.receiver[1070]).toBe(974);
  expect(proposal.cell(1070)).toMatchObject({ terrain: "Flat", biome: "Grassland", rain: 99 });
  expect(proposal.rivers).toContainEqual({ plot: 1070, receiver: 974, riverClass: "MINOR" });
  expect(proposal.rivers).toContainEqual({ plot: 815, receiver: 718, riverClass: "NAVIGABLE" });
  expect(proposal.cover).toContainEqual(
    expect.objectContaining({ plot: 1070, name: "FEATURE_FOREST" })
  );
  expect(proposal.wonders).toBeFunction();
  expect(proposal.deposits).toBeFunction();
  expect(proposal.fertility).toBeFunction();
  expect(proposal.seats).toBeFunction();
}, 30000);

test("cold editor and playable selection agree on the portable member, paths and final effect", async () => {
  const saved = definition.preset();
  expect(entry.catalogConfigs).toEqual([saved]);
  expect(heartlandsRelease.memberIds).toEqual([saved.id]);
  expect(entry.defaultCanonicalConfig.id).toBe("heartlands-current");
  expect(entry.defaultCanonicalConfig.config).toEqual(saved.config);
  expect(entry.draft).toEqual(studioDraftSetup);
  const dag = await entry.loadDag();
  expect(dag).toEqual(heartlands.graph());
  const final = dag.stages.at(-1)!.steps[0]!;
  expect(final.stepId).toBe("realize-map");
  expect(final.artifactRequires).toHaveLength(8);
  const steps = entry.uiMeta.stages.flatMap((stage) => stage.steps);
  const users = (name: string) =>
    steps
      .filter((step) => step.settingsPaths.some((path) => path.length === 1 && path[0] === name))
      .map((step) => step.stepId);
  expect(users("compression")).toEqual(["orogeny", "ice-ages"]);
  expect(users("recovery")).toEqual(["canopy", "succession"]);
  expect(steps.at(-1)!.settingsPaths).toEqual([]);
  for (const bad of [
    { ...saved, recipe: "standard" },
    { ...saved, latitudeBounds: { topLatitude: 0, bottomLatitude: 0 } },
    { ...saved, config: { sea: 0.2 } },
    { ...saved, config: { ...saved.config, unknown: true } },
    { ...saved, config: { ...saved.config, anchor: pin(setup, heartlands.defaults) } },
  ]) {
    expect(() => entry.admitCanonicalConfig(bad)).toThrow();
    expect(() => definition.select(bad)).toThrow();
  }
});
