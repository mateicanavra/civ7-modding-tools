import { build } from "esbuild";
import { mapProgramOptions } from "../../src/tools/compiler.js";

/** Only diagnostic fixtures accept virtual source. Neither public producer can supply code. */
export async function bundleCiv7MapScript(args: {
  source: string;
  sourceName: string;
  appRoot: string;
}): Promise<string> {
  const result = await build({
    ...mapProgramOptions(args.appRoot),
    stdin: {
      contents: args.source,
      loader: "ts",
      resolveDir: args.appRoot,
      sourcefile: args.sourceName,
    },
  });
  const [output] = result.outputFiles;
  if (!output || result.outputFiles.length !== 1)
    throw new Error(`Expected one Civ7 map script for ${args.sourceName}.`);
  return output.text;
}
