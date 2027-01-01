import { mapCatalog } from "@civ7/mapgen-catalog";
import { expect, it } from "vitest";
import { TEST_BROWSER_RUN_INITIAL_SETUP } from "../setup";

it("keeps the actual admitted map setup after the caller changes its request", async () => {
  const entry = mapCatalog.get("standard");
  const definition = await entry.load();
  const draft = entry.defaultCanonicalConfig;
  const selected = definition.select(draft);
  const aliveMajorPlayerIds = [7, 2, 11];
  const facts = {
    ...TEST_BROWSER_RUN_INITIAL_SETUP,
    latitudeBounds: draft.latitudeBounds,
    aliveMajorPlayerIds,
    options: {
      ...TEST_BROWSER_RUN_INITIAL_SETUP.options,
      player: aliveMajorPlayerIds.map((playerId) => ({ playerId, options: {} })),
    },
  };
  const program = selected.compile(facts);
  aliveMajorPlayerIds[0] = 0;
  expect(program.inspect().initialSetup.value).toMatchObject({
    aliveMajorPlayerIds: [7, 2, 11],
    gameSeed: facts.gameSeed,
    map: {
      mapSeed: facts.mapSeed,
      latitudeBounds: draft.latitudeBounds,
      selection: { id: facts.mapSizeId, dimensions: facts.dimensions },
    },
  });
});
