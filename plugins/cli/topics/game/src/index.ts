import type { Civ7LocalClient } from "@civ7/local-api/client";
import type { PlayReader } from "@civ7/play/client";
import { defineCliTopicPlugin } from "@habitat-ai/sdk/plugins/cli";
import autoplay from "./commands/game/autoplay.js";
import begin from "./commands/game/begin.js";
import exit from "./commands/game/exit.js";
import health from "./commands/game/health.js";
import launch from "./commands/game/launch.js";
import localData from "./commands/game/local-data/inspect.js";
import grid from "./commands/game/map/grid.js";
import summary from "./commands/game/map/summary.js";
import visibility from "./commands/game/map/visibility.js";
import current from "./commands/game/operations/current.js";
import endTurn from "./commands/game/play/end-turn.js";
import notifications from "./commands/game/play/notifications/list.js";
import priorities from "./commands/game/play/priorities.js";
import readyCity from "./commands/game/play/ready-city.js";
import rehydrate from "./commands/game/play/rehydrate.js";
import topics from "./commands/game/play/topics.js";
import movePreview from "./commands/game/play/unit/move-preview.js";
import readyUnit from "./commands/game/play/unit/ready.js";
import restart from "./commands/game/restart.js";
import returnToMenu from "./commands/game/return-to-menu.js";
import start from "./commands/game/start.js";
import status from "./commands/game/status.js";
import watch from "./commands/game/watch.js";
import { connection, gameServices, type Identify, localFiles, type Observe } from "./services.js";
import type { SessionReaders } from "./session.js";

type Inputs = SessionReaders & {
  launchGame: Parameters<typeof launch>[0];
  localDataHost: Parameters<typeof localData>[0];
  play: PlayReader;
  identify: Identify;
  observe: Observe;
  appendObservation: Parameters<typeof watch>[1];
  localApi: () => Promise<
    Pick<
      Civ7LocalClient,
      "autoplay" | "exit" | "operations" | "restart" | "start" | "begin" | "returnToMenu"
    >
  >;
};

export function gameTopic({
  launchGame,
  localDataHost,
  play,
  identify,
  observe,
  observeGameProcess,
  observeSession,
  endpoint,
  localApi,
  appendObservation,
}: Inputs) {
  return defineCliTopicPlugin({
    capability: "game",
    services: gameServices(play),
    resourceRequirements: [connection, localFiles],
    commands: [
      autoplay(localApi),
      begin(localApi),
      current(localApi),
      exit(localApi),
      restart(localApi),
      returnToMenu(localApi),
      start(localApi),
      health(endpoint, observe),
      status(observe, { endpoint, observeGameProcess, observeSession }),
      watch(identify, appendObservation),
      launch(launchGame),
      localData(localDataHost),
      grid(identify),
      summary(identify),
      visibility(identify),
      topics,
      endTurn(identify),
      notifications(identify),
      priorities(identify),
      readyCity(identify),
      rehydrate(identify),
      movePreview(identify),
      readyUnit(identify),
    ],
  });
}
