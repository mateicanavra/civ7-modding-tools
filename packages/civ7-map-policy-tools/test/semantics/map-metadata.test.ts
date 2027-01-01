import { expect, it } from "bun:test";
import { resolvePlayerLimits } from "../../src/map-metadata.js";

const size = {
  MapSizeType: "MAPSIZE_TEST",
  MinPlayers: "3",
  DefaultPlayers: "5",
  MaxPlayers: "7",
};

it("reads both bounds from setup even when neither equals the default", () => {
  expect(resolvePlayerLimits(size)).toEqual({ id: "MAPSIZE_TEST", minPlayers: 3, maxPlayers: 7 });
});

it("rejects missing, malformed and inconsistent roster bounds", () => {
  expect(() => resolvePlayerLimits({ MapSizeType: "MAPSIZE_TEST" })).toThrow("MinPlayers");
  expect(() => resolvePlayerLimits({ ...size, MaxPlayers: "7.5" })).toThrow("MaxPlayers");
  for (const overrides of [{ MinPlayers: "0" }, { MinPlayers: "6" }, { MaxPlayers: "4" }]) {
    expect(() => resolvePlayerLimits({ ...size, ...overrides })).toThrow("MAPSIZE_TEST");
  }
});
