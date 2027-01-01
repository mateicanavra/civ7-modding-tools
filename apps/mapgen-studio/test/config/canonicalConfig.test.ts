import { describe, expect, it } from "vitest";
import {
  admitCanonicalConfig,
  getRecipeDefaultCanonicalConfig,
} from "@/features/configAuthoring/canonicalConfig";
import { STUDIO_RECIPE_ARTIFACTS } from "@/recipes/catalog";

describe.each(STUDIO_RECIPE_ARTIFACTS)("complete $id document", ({ id }) => {
  it("admits the exact portable snapshot and isolates it from later edits", () => {
    const source = structuredClone(getRecipeDefaultCanonicalConfig(id));
    const admitted = admitCanonicalConfig(source);
    expect(admitted).toStrictEqual(source);
    expect(admitted?.config).not.toBe(source.config);
    expect(Object.isFrozen(admitted)).toBe(true);
    expect(Object.isFrozen(admitted?.config)).toBe(true);
    for (const [key, setting] of Object.entries(source.config)) {
      if (setting && typeof setting === "object") {
        expect(Object.isFrozen(admitted?.config[key])).toBe(true);
      }
    }
  });

  it("rejects incomplete and nonportable settings without supplying defaults", () => {
    const draft = getRecipeDefaultCanonicalConfig(id);
    for (const config of [
      null,
      new Date(0),
      Number.POSITIVE_INFINITY,
      new (class CustomConfig {})(),
      { ...draft.config, $schema: "foreign" },
    ]) {
      expect(admitCanonicalConfig({ ...draft, config })).toBeUndefined();
    }
    for (const key of Object.keys(draft.config)) {
      const incomplete = { ...draft.config };
      delete incomplete[key];
      expect(admitCanonicalConfig({ ...draft, config: incomplete }), key).toBeUndefined();
      expect(Object.hasOwn(incomplete, key)).toBe(false);
    }
  });
});
