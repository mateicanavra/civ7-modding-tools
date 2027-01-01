import * as fs from "node:fs";
import { pathToFileURL } from "node:url";
import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Flags, ux } from "@oclif/core";
import { Effect } from "effect";
import { type LocalMods, localModsFailure } from "../../../operations.js";

export default function deploy(mods: LocalMods) {
  return createOclifCommand({
    id: "mod:manage:deploy",
    summary: "Deploy a mod folder into the Civ7 Mods directory",
    description:
      "Replace the entire Mods/<id> folder with the contents of a complete mod directory. " +
      "For repository map releases, use the target that checks the release inventory before installation.\n" +
      "  nx run map-releases:deploy-swooper\n" +
      "  nx run map-releases:deploy-heartlands\n" +
      "  nx run map-releases:deploy-pack",
    examples: [
      "<%= config.bin %> mod manage deploy --input ./dist/mod --id my-mod --dir ./sandbox/Mods",
    ],
    args: {},
    flags: {
      input: Flags.string({
        char: "i",
        description: "Input directory of the mod files",
        required: true,
      }),
      id: Flags.string({
        char: "m",
        description: "Target mod id (directory name under Mods/)",
        required: true,
      }),
      dir: Flags.string({ description: "Override Mods directory path" }),
    },
    effect: ({ flags }) =>
      Effect.try({
        try: () => {
          const inputDir = flags.input;
          if (!fs.existsSync(inputDir)) ux.error(`Input directory not found: ${inputDir}`);
          const modsDir =
            flags.dir ??
            mods.resolveModsDir({
              platform: process.platform,
              home: process.env.HOME,
              userProfile: process.env.USERPROFILE,
            }).modsDir;
          const res = mods.deployMod({ inputDir, modId: flags.id!, modsDir });
          ux.stdout(`✅ Deployed to: ${res.targetDir}`);
          // Provide a clickable URL variant for terminals/editors where spaces break path detection
          ux.stdout(`Open: ${pathToFileURL(res.targetDir).toString()}`);
        },
        catch: (cause) => localModsFailure("deploy", cause),
      }),
  });
}
