import { describe, expect, test } from "bun:test";
import { createMapCatalog, mapCatalog } from "@civ7/mapgen-catalog";
import { canonicalMapConfigDigest } from "@civ7/mapgen-catalog/digest";
import { mapCatalog as editor, supportsStudioDraftSetup } from "@civ7/mapgen-catalog/editor";

describe("shipped map catalog", () => {
  test("the editor receives the same choices but no executable bindings", () => {
    expect(editor.choices).toEqual(mapCatalog.choices);
    for (const { load, ...metadata } of mapCatalog.entries) {
      expect(editor.get(metadata.id)).toEqual(metadata);
      expect(typeof load).toBe("function");
    }
  });

  test("both shipped recipes advertise their draft sizes before loading the map", () => {
    for (const { draft } of editor.entries) {
      expect(supportsStudioDraftSetup(draft, "MAPSIZE_STANDARD", 6)).toBe(true);
      expect(supportsStudioDraftSetup(draft, "MAPSIZE_LARGE", 10)).toBe(true);
      expect(supportsStudioDraftSetup(draft, "MAPSIZE_TINY", 10)).toBe(false);
    }
    expect(supportsStudioDraftSetup(undefined, "MAPSIZE_LARGE", 10)).toBe(false);
  });

  test("each named map selects the same recipe, settings and graph as the editor", async () => {
    expect(mapCatalog.entries.map((entry) => entry.id)).toEqual(["standard", "orison-heartlands"]);
    for (const entry of mapCatalog.entries) {
      const definition = await entry.load();
      const dag = await entry.loadDag();
      expect(dag.recipeId).toBe(entry.id);
      expect(dag.recipeKey).toBe(`${entry.uiMeta.namespace}/${entry.id}`);
      expect(entry.catalogConfigs.length).toBeGreaterThan(0);
      for (const config of entry.catalogConfigs) {
        const choice = mapCatalog.choice(config.id);
        expect(choice).toEqual(config);
        expect(mapCatalog.get(choice.recipe)).toBe(entry);
        expect(definition.select(choice).envelope).toEqual(choice);
        expect(mapCatalog.admit(JSON.parse(JSON.stringify(choice)))).toEqual(choice);
        expect(() => mapCatalog.admit({ ...choice, config: {} })).toThrow();
        expect(canonicalMapConfigDigest({ ...choice, name: "Different name" })).not.toBe(
          canonicalMapConfigDigest(choice)
        );
      }
    }
  });

  test("missing and duplicate choices do not fall back to the first map", () => {
    const [first, second] = mapCatalog.entries;
    expect(() => createMapCatalog([first, first])).toThrow("Duplicate map recipe");
    expect(() => createMapCatalog([{ ...first, catalogConfigs: second.catalogConfigs }])).toThrow(
      "belongs to another recipe"
    );
    const other = { ...second.catalogConfigs[0], id: first.catalogConfigs[0].id };
    expect(() => createMapCatalog([first, { ...second, catalogConfigs: [other] }])).toThrow(
      "Duplicate map choice"
    );
    expect(() => mapCatalog.choice("unknown")).toThrow();
    expect(() => mapCatalog.admit({ ...other, recipe: "unknown" })).toThrow();
  });
});
