import { expect, it } from "bun:test";
import { buildDelaunayMesh } from "@mapgen/lib/mesh/index.js";

it("separates deterministic mesh streams by the caller's label", () => {
  const input = { width: 12, height: 8, cellCount: 8, rngSeed: 91, relaxationSteps: 0 };
  const sites = (label: string) => buildDelaunayMesh({ ...input, label }).siteX;
  expect(sites("shore")).toEqual(sites("shore"));
  expect(sites("interior")).not.toEqual(sites("shore"));
});
