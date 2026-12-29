import { readOclifCommandSource } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Flags, Parser } from "@oclif/core";
import { Effect } from "effect";

// Unit-test the topic's parser and effect. Only the app suite exercises host admission.
export async function run(
  command: { source: unknown; effect: (context: never) => unknown },
  argv: string[] = [],
  bindings?: { resources: object; clients: object }
) {
  const { args, flags, metadata } = readOclifCommandSource(command.source);
  const input = await Parser.parse(argv, {
    args,
    flags: metadata.enableJsonFlag ? { ...flags, json: Flags.boolean({}) } : flags,
    strict: metadata.strict ?? true,
  });
  const program = command.effect({ input, ...bindings } as never);
  if (Effect.isEffect(program))
    return Effect.runPromise(program as Effect.Effect<unknown, unknown>);
  if (!program || typeof program !== "object" || !("next" in program))
    throw new Error("Expected a topic effect");
  return Effect.runPromise(
    Effect.gen(() => program as Generator<Effect.Effect<unknown, unknown>, unknown, unknown>)
  );
}
