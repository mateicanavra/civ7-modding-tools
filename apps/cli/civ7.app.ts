import { dataTopic } from "@civ7/cli-data";
import { docsTopic } from "@civ7/cli-docs";
import { gameTopic } from "@civ7/cli-game";
import { gitModTopic } from "@civ7/cli-git-mod";
import { mapgenTopic } from "@civ7/cli-mapgen";
import * as git from "@civ7/plugin-git";
import * as mods from "@civ7/plugin-mods";
import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import * as NodePath from "@effect/platform-node/NodePath";
import { defineApp } from "@habitat-ai/sdk/app";
import { Layer } from "effect";
import { observeGameProcess } from "./src/runtime/adapters/game-process.js";
import { launchGame } from "./src/runtime/adapters/launch.js";
import { localConnection } from "./src/runtime/adapters/local-api.js";
import { localDataHost } from "./src/runtime/adapters/local-data.js";
import { diagnostics } from "./src/runtime/adapters/mapgen-diagnostics.js";
import { identify, observe, observeSession, play } from "./src/runtime/adapters/play.js";
import { tunerConfigForCli } from "./src/runtime/adapters/tuner.js";
import { appendObservation } from "./src/runtime/adapters/watch.js";

async function localApi() {
  const settings = await localConnection(process.env);
  const { createLocalClient } = await import("@civ7/local-api/client");
  return createLocalClient(settings);
}

export const app = defineApp({
  id: "civ7",
  plugins: [
    dataTopic(Layer.merge(NodeFileSystem.layer, NodePath.layer)),
    docsTopic,
    gameTopic({
      launchGame,
      localDataHost: { ...localDataHost, paths: NodePath.layer },
      play,
      identify,
      observe,
      observeGameProcess,
      observeSession,
      endpoint: tunerConfigForCli.endpoint,
      localApi,
      appendObservation,
    }),
    gitModTopic(git, mods),
    mapgenTopic(diagnostics),
  ],
});
