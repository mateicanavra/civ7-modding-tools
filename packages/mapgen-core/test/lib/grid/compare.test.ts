import { expect, test } from "bun:test";
import { compareGridValues } from "../../../src/lib/grid/compare.js";

test("exact comparison retains signed zero and distinguishes non-finite changes", () => {
  expect(compareGridValues([NaN, -0, 7, Infinity], [NaN, 0, 2, -Infinity])).toEqual({
    firstIndex: 1,
    hamming: 3,
    nonFiniteMismatchCount: 1,
    maxAbsDiff: 5,
  });
  expect(compareGridValues(new Uint8Array([1, 0]), [1, 0])).toMatchObject({
    hamming: 0,
    firstIndex: null,
  });
  expect(() => compareGridValues([1], [])).toThrow(/length mismatch/);
});
