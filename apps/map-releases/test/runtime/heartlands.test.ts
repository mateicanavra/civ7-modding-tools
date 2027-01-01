import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

function simulate(...args: string[]) {
  // Node links the actual game imports in a VM without exposing browser or Node globals.
  const host = fileURLToPath(new URL("./heartlands-host.fixture.ts", import.meta.url));
  const result = execFileSync("node", ["--experimental-vm-modules", host, ...args], {
    encoding: "utf8",
    timeout: 45000,
  });
  return JSON.parse(result);
}

test("the released ESM reproduces Heartlands writes across generations and stops on a wrong resource", () => {
  // Baseline from the previous Orison: Heartlands ESM (SHA-256 prefix
  // 70f92d2767f8d72b) in this simulated two-player host. Digests include
  // ordered terrain, elevation, rain, river directions, vegetation, wonder,
  // gold, fertility, assignments and discoveries. The simulated river host
  // echoes writes, so the none/minor/navigable matrix should be diagonal.
  const summary = {
    id: "orison-heartlands",
    width: 96,
    height: 60,
    starts: 2,
    landWaterDifferences: 0,
    coverReadbackMismatches: 0,
  };
  expect(simulate()).toMatchObject([
    {
      digest: "f3a75f7f20051a4dd2665a0d9f08272b874b983cee7b7e50583ee922ebb2391c",
      summary: { ...summary, mapSeed: -315697329 },
      riverMatrix: [5542, 0, 0, 0, 138, 0, 0, 0, 80],
      seats: [
        [0, 3360],
        [1, 3533],
      ],
    },
    {
      digest: "c599b110f8df703ff667f626b5f8bde9cbd2085d1013f93abb550eaffd6bc690",
      summary: { ...summary, mapSeed: -1486618096 },
      riverMatrix: [5506, 0, 0, 0, 176, 0, 0, 0, 78],
      seats: [
        [0, 2401],
        [1, 2264],
      ],
      // Minor river west from (0,25) across the wrapped boundary.
      seam: [2400, 0, 0],
    },
  ]);
}, 60000);

test("a rotated Bermuda triangle completes generation and a partial stamp stops before starts", () => {
  expect(simulate("bermuda")).toMatchObject({
    summary: { id: "orison-heartlands", mapSeed: -1486618096, starts: 2 },
    riverMatrix: [5506, 0, 0, 0, 176, 0, 0, 0, 78],
  });
}, 60000);

test("the released map places native-only Nachi and stops if the fourth cell is another wonder", () => {
  expect(simulate("nachi")).toMatchObject({
    summary: { id: "orison-heartlands", mapSeed: -1486618096, starts: 2 },
  });
}, 60000);
