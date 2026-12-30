import type { WorldSettings } from "@civ7/mapgen-studio-ui/types";
import type { BrowserRunInitialSetup } from "../../browser-runner/protocol";

/** Last admitted request. Only the browser runner can establish completion. */
export type BrowserRunSnapshot = Readonly<{
  authoringRevision: number;
  mapId: string;
  seed: string;
  gameSeed: number;
  playerIds: readonly number[];
  hasOptionOverrides: boolean;
  worldSettings: Readonly<WorldSettings>;
}>;

/** Keep the values sent to the worker without retaining the recipe or option payloads. */
export function buildBrowserRunSnapshot(args: {
  authoringRevision: number;
  mapId: string;
  worldSettings: WorldSettings;
  setup: BrowserRunInitialSetup;
}): BrowserRunSnapshot {
  const { setup } = args;
  const { options } = setup;
  return {
    authoringRevision: args.authoringRevision,
    mapId: args.mapId,
    seed: String(setup.mapSeed),
    gameSeed: setup.gameSeed,
    playerIds: [...setup.aliveMajorPlayerIds],
    hasOptionOverrides:
      Object.keys(options.map).length > 0 ||
      Object.keys(options.game).length > 0 ||
      options.player.some(({ options }) => Object.keys(options).length > 0),
    worldSettings: { ...args.worldSettings },
  };
}
