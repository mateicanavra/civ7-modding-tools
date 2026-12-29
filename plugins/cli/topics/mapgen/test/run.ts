import { readOclifCommandSource } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Flags, Parser } from "@oclif/core";
import { Effect } from "effect";

// Unit-test the topic's parser and effect. Only the app suite exercises host admission.
export async function run(
  command: { source: unknown; effect: (context: never) => unknown },
  argv: string[] = []
) {
  const { args, flags, metadata } = readOclifCommandSource(command.source);
  const input = await Parser.parse(argv, {
    args,
    flags: metadata.enableJsonFlag ? { ...flags, json: Flags.boolean({}) } : flags,
    strict: metadata.strict ?? true,
  });
  const program = command.effect({ input } as never);
  if (!Effect.isEffect(program)) throw new Error("Expected a self-contained topic effect");
  return Effect.runPromise(program as Effect.Effect<unknown, unknown>);
}
