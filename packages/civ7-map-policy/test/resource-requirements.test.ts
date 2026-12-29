import { describe, expect, it } from "bun:test";

import {
  CIV7_BROWSER_TABLES_V0,
  CIV7_POLICY_TABLES_V1,
  getUnconditionalResourceRequirementBasisForAge,
} from "../src/index.js";

describe("unconditional resource requirements", () => {
  it("reports every roster-independent official basis for an age-valid resource", () => {
    expect(
      getUnconditionalResourceRequirementBasisForAge("RESOURCE_HORSES", "AGE_ANTIQUITY")
    ).toEqual(["staple", "unlocks-civ"]);
  });

  it("includes fish as a staple without requiring a specific leader", () => {
    expect(
      getUnconditionalResourceRequirementBasisForAge("RESOURCE_FISH", "AGE_ANTIQUITY")
    ).toEqual(["staple"]);
  });

  it("keeps roster-dependent resources out of the static requirement basis", () => {
    const incense = String(CIV7_BROWSER_TABLES_V0.resourceTypes.RESOURCE_INCENSE);
    expect(CIV7_POLICY_TABLES_V1.resourceValidAges[incense]).toContain("AGE_ANTIQUITY");
    expect(CIV7_POLICY_TABLES_V1.resourceRequiredLeaders[incense]).toContain("LEADER_ASHOKA");
    expect(
      getUnconditionalResourceRequirementBasisForAge("RESOURCE_INCENSE", "AGE_ANTIQUITY")
    ).toEqual([]);
  });

  it("applies the valid-age gate before static requirement flags", () => {
    expect(getUnconditionalResourceRequirementBasisForAge("RESOURCE_IRON", "AGE_MODERN")).toEqual(
      []
    );
  });

  it("refuses resource identifiers outside the official corpus", () => {
    expect(() =>
      getUnconditionalResourceRequirementBasisForAge(
        "RESOURCE_NOT_OFFICIAL" as `RESOURCE_${string}`,
        "AGE_ANTIQUITY"
      )
    ).toThrow("Unknown official resource type");
  });
});
