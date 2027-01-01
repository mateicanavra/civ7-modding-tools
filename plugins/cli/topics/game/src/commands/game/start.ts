import type { Civ7LocalClient } from "@civ7/local-api/client";
import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Errors, Flags } from "@oclif/core";
import { Option, Schema } from "effect";
import {
  closed,
  decodeStartRefusal,
  identifier,
  presentAction,
  requestFlags,
  runAction,
  targetFor,
} from "../../prepared-action.js";

type Connect = () => Promise<Pick<Civ7LocalClient, "start">>;

const controllerId = "civ7-controller";
const modId = Schema.String.check(
  Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/),
  Schema.makeFilter((id) => !["mod-swooper-studio-run", controllerId].includes(id.toLowerCase()))
);
const mapId = Schema.String.check(
  Schema.isMaxLength(96),
  Schema.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
);
const mapSize = Schema.String.check(Schema.isPattern(/^MAPSIZE_[A-Z0-9_]{1,64}$/));
const seedLimits = { min: -2147483648, max: 2147483647 };
const seed = Schema.Int.check(
  Schema.isBetween({ minimum: seedLimits.min, maximum: seedLimits.max })
);
const parseRequest = Schema.decodeUnknownSync(
  Schema.Struct({
    action: Schema.Literal("start"),
    requestId: identifier,
    expectedTarget: Schema.Struct({
      ...targetFor("shell").fields,
      mapScript: Schema.NonEmptyString,
    }),
    mapId: Schema.optionalKey(mapId),
    modId,
    mapSize,
    mapSeed: seed,
    gameSeed: seed,
    inventoryDigest: Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/)),
  }),
  closed
);

function decodeRequest(value: unknown) {
  const request = parseRequest(value);
  const { mapScript } = request.expectedTarget;
  const prefix = "{" + request.modId + "}/";
  const path = mapScript.slice(prefix.length);
  if (
    !mapScript.startsWith(prefix) ||
    !path.endsWith(".js") ||
    /[{}:?#%\\\r\n\0]/.test(path) ||
    path
      .split("/")
      .some((part) => !part || part.trim() !== part || part === "." || part === "..") ||
    (request.mapId !== undefined && path !== "maps/" + request.mapId + ".js")
  )
    throw new Error("Invalid installed map selection.");
  return request;
}

export default function start(connect: Connect) {
  return createOclifCommand({
    id: "game:start",
    summary: "Prepare or start a single-player game with an installed map",
    description:
      "Stay at the Civ VII main menu. Prepare with an installed mod ID, native size and both " +
      "signed seeds. Include --map-id for a multi-map mod. Save result.request " +
      "and review the installation digest and shell target before --send. Setup can change even " +
      "when Host fails. Check --receipt with the same request. Never retry automatically. " +
      "Check loading separately. Start never presses Begin.",
    examples: [
      "<%= config.bin %> game start --mod-id orison-heartlands --size MAPSIZE_LARGE --map-seed=-1 --game-seed 0 --json",
      "<%= config.bin %> game start --mod-id civ7-map-pack --map-id orison-heartlands --size MAPSIZE_LARGE --map-seed=-1 --game-seed 0 --json",
      '<%= config.bin %> game start --send "$request" --json',
      '<%= config.bin %> game start --receipt "$request" --json',
    ],
    args: {},
    flags: {
      ...requestFlags("Start", decodeRequest),
      "mod-id": Flags.string({
        description: "Installed named map mod ID. Use Play in Studio for drafts.",
        exactlyOne: ["mod-id", "send", "receipt"],
        dependsOn: ["size", "map-seed", "game-seed"],
        parse: async (value) => {
          if (value.toLowerCase() === controllerId)
            throw new Errors.CLIError("The Controller hosts Studio drafts. Use Play in Studio.");
          if (!Schema.is(modId)(value))
            throw new Errors.CLIError("Expected an installed map mod ID.");
          return value;
        },
      }),
      "map-id": Flags.string({
        description: "Exact registered map ID, required when the mod contains multiple maps",
        dependsOn: ["mod-id"],
        parse: async (value) => {
          if (!Schema.is(mapId)(value))
            throw new Errors.CLIError("Expected a lowercase map ID, such as swooper-earthlike.");
          return value;
        },
      }),
      size: Flags.string({
        description: "Native map size identifier, such as MAPSIZE_LARGE",
        dependsOn: ["mod-id"],
        parse: async (value) => {
          if (!Schema.is(mapSize)(value))
            throw new Errors.CLIError("Expected a MAPSIZE_ identifier.");
          return value;
        },
      }),
      "map-seed": Flags.integer({
        ...seedLimits,
        dependsOn: ["mod-id"],
        description: "Signed 32-bit map seed",
      }),
      "game-seed": Flags.integer({
        ...seedLimits,
        dependsOn: ["mod-id"],
        description: "Signed 32-bit game seed",
      }),
    },
    effect: ({ flags }) =>
      runAction(
        "Start",
        async () => (await connect()).start,
        flags,
        async (api, requestId) => {
          const {
            "mod-id": modId,
            "map-id": mapId,
            size: mapSize,
            "map-seed": mapSeed,
            "game-seed": gameSeed,
          } = flags;
          if (!modId || !mapSize || mapSeed === undefined || gameSeed === undefined) return null;
          const prepared = await api.prepare({
            requestId,
            modId,
            ...(mapId === undefined ? {} : { mapId }),
            mapSize,
            mapSeed,
            gameSeed,
          });
          if (!prepared) return null;
          if ("kind" in prepared) return Option.getOrNull(decodeStartRefusal(prepared));
          const request = decodeRequest(prepared);
          if (
            request.modId !== modId ||
            request.mapId !== mapId ||
            request.mapSize !== mapSize ||
            request.mapSeed !== mapSeed ||
            request.gameSeed !== gameSeed
          )
            return null;
          return request;
        }
      ),
    present: (result, cli, { flags }) => presentAction("Start", result, cli, flags.json),
  });
}
