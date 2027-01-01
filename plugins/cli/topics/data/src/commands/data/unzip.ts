import { unzipResources } from "@civ7/plugin-files";
import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Args, Flags, ux } from "@oclif/core";
import { Effect } from "effect";
import { resourceFailure } from "../../resource-failure.js";
import { type DataPlatform, loadResourcePaths } from "../../resource-paths.js";

export default function unzip(platform: DataPlatform) {
  return createOclifCommand({
    id: "data:unzip",
    summary: "Unzips Civilization VII resources based on a profile.",
    description: `
Reads profiles from the CLI config to extract a resource archive.
By default extraction replaces .civ7/outputs/extracted. Use a profile or an explicit destination to override it. Do not target the official resources submodule.
`,
    examples: [
      "<%= config.bin %> data unzip",
      "<%= config.bin %> data unzip full",
      "<%= config.bin %> data unzip --config ./my-config.jsonc default",
      "<%= config.bin %> data unzip default ./my-custom-archive.zip ./my-custom-output-dir",
    ],
    args: {
      profile: Args.string({
        description: "The profile to use from the config file.",
        required: false,
        default: "default",
      }),
      zipfile: Args.string({
        description: "Overrides the source path for the zip archive.",
        required: false,
      }),
      extractpath: Args.string({
        description: "Overrides the output directory for extraction.",
        required: false,
      }),
    },
    flags: {
      config: Flags.string({
        description: "Path to the configuration file.",
        required: false,
      }),
    },
    effect: ({ args, flags }) =>
      Effect.gen(function* () {
        const paths = yield* loadResourcePaths({ ...flags, profile: args.profile });
        if (paths.file) ux.stdout(`→ Using config: ${paths.file}`);
        else ux.warn("Config file not found; using default settings.");
        if (!paths.profile.found && paths.profile.name !== "default") {
          ux.warn(`Profile '${paths.profile.name}' not found. Using global settings.`);
        }
        const summary = yield* Effect.tryPromise(() =>
          unzipResources({
            projectRoot: paths.projectRoot,
            zip: paths.archive(args.zipfile),
            dest: paths.extraction(args.extractpath),
          })
        );

        ux.stdout(`✅ Successfully unpacked resources to: ${summary.outputPath}`);
        ux.stdout("");
        ux.stdout("+--------------------------------------------------------+");
        ux.stdout(`| Unzip Operation Summary for Profile: '${paths.profile.name.padEnd(18)}' |`);
        ux.stdout("+-----------------------------+--------------------------+");
        ux.stdout(
          `| Archive Size                | ${formatBytes(summary.archiveSizeBytes).padEnd(24)} |`
        );
        ux.stdout(
          `| Uncompressed Size           | ${formatBytes(summary.uncompressedSizeBytes).padEnd(24)} |`
        );
        ux.stdout("+-----------------------------+--------------------------+");
        ux.stdout("");
      }).pipe(
        Effect.mapError((error) => resourceFailure("unzip", error)),
        Effect.provide(platform)
      ),
  });
}
function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${parseFloat((bytes / Math.pow(1024, i)).toFixed(2))} ${units[i]}`;
}
