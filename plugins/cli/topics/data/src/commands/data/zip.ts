import { zipResources } from "@civ7/plugin-files";
import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Args, Flags, ux } from "@oclif/core";
import { Effect, FileSystem } from "effect";
import { resourceFailure } from "../../resource-failure.js";
import { type DataPlatform, loadResourcePaths } from "../../resource-paths.js";

export default function zip(platform: DataPlatform) {
  return createOclifCommand({
    id: "data:zip",
    summary: "Zips Civilization VII resources based on a profile.",
    description: `
Reads profiles from the CLI config to create a zip archive of the game's resources.
Automatically detects OS defaults but can be overridden. Supports include/exclude patterns and prints a summary.
`,
    examples: [
      "<%= config.bin %> data zip",
      "<%= config.bin %> data zip full",
      "<%= config.bin %> data zip --verbose assets",
      "<%= config.bin %> data zip --config ./my-config.jsonc default",
      "<%= config.bin %> data zip default ./my-custom-archive.zip",
    ],
    args: {
      profile: Args.string({
        description: "The profile to use from the config file.",
        required: false,
        default: "default",
      }),
      zipfile: Args.string({
        description: "Overrides the output path for the zip archive.",
        required: false,
      }),
    },
    flags: {
      verbose: Flags.boolean({
        char: "v",
        description: "Enables verbose output from the zip command.",
        required: false,
        default: false,
      }),
      config: Flags.string({
        description: "Path to the configuration file.",
        required: false,
      }),
      installDir: Flags.string({
        description: "Override Civ7 install directory (source)",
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
        const srcDir = paths.installDir;

        const fs = yield* FileSystem.FileSystem;
        if (!srcDir || !(yield* fs.exists(srcDir))) {
          return yield* Effect.try(() =>
            ux.error(
              `Source directory not found: ${srcDir}\nPlease ensure the path is correct or set 'inputs.installDir' in the config.`
            )
          );
        }

        ux.stdout(`→ Using source: ${srcDir}`);

        ux.stdout(`→ Zipping resources with profile '${args.profile}'...`);
        const summary = yield* Effect.tryPromise(() =>
          zipResources({
            projectRoot: paths.projectRoot,
            srcDir,
            out: paths.archive(args.zipfile),
            include: paths.profile.include,
            exclude: paths.profile.exclude,
            verbose: flags.verbose,
          })
        );

        ux.stdout(`✅ Successfully created archive: ${summary.outputPath}`);
        ux.stdout("");
        ux.stdout("+------------------------------------------------------+");
        ux.stdout(`| Zip Operation Summary for Profile: '${paths.profile.name.padEnd(18)}' |`);
        ux.stdout("+-----------------------------+------------------------+");
        ux.stdout(
          `| Uncompressed Size           | ${formatBytes(summary.uncompressedSizeBytes).padEnd(22)} |`
        );
        ux.stdout(
          `| Final Archive Size          | ${formatBytes(summary.archiveSizeBytes).padEnd(22)} |`
        );
        ux.stdout("+-----------------------------+------------------------+");

        // GitHub Size Limit Check
        const GITHUB_LIMIT_BYTES = 100 * 1024 * 1024; // 100 MB
        if (summary.archiveSizeBytes > GITHUB_LIMIT_BYTES) {
          ux.stdout("");
          ux.warn(
            `Archive size (${formatBytes(summary.archiveSizeBytes)}) exceeds GitHub's 100 MB file limit.`
          );
          ux.stdout("   Consider using Git LFS or a different hosting solution.");
        }
      }).pipe(
        Effect.mapError((error) => resourceFailure("zip", error)),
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
