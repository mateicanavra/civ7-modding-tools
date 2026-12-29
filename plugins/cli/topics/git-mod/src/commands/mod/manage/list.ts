import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Flags, ux } from "@oclif/core";
import { Effect } from "effect";
import { type LocalMods, localModsFailure } from "../../../operations.js";

export default function list(mods: LocalMods) {
  return createOclifCommand({
    id: "mod:manage:list",
    summary: "List locally installed Civ7 mods in the Mods directory",
    description: "Finds the Mods directory on this machine and lists subdirectories.",
    args: {},
    flags: {
      dir: Flags.string({ description: "Override Mods directory path" }),
    },
    effect: ({ flags }) =>
      Effect.try({
        try: () => {
          const base =
            flags.dir ??
            mods.resolveModsDir({
              platform: process.platform,
              home: process.env.HOME,
              userProfile: process.env.USERPROFILE,
            }).modsDir;
          const installed = mods.listMods(base);
          if (installed.length === 0) {
            ux.stdout("No mods found.");
            return;
          }
          ux.stdout(`Mods directory: ${base}`);
          for (const m of installed) ux.stdout(`- ${m}`);
        },
        catch: (cause) => localModsFailure("list", cause),
      }),
  });
}
