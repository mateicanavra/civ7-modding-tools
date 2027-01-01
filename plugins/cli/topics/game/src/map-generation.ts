import type { FileTail, ReadFiles } from "@civ7/filesystem";
import { Effect, Option, Path, Schema } from "effect";

const count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));
const dimension = Schema.Int.check(Schema.isGreaterThan(0));
const decode = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      id: Schema.String.check(Schema.isPattern(/^[\w.-]+$/)),
      mapSeed: Schema.Number.check(Schema.isInt32()),
      width: dimension,
      height: dimension,
      starts: count,
      landWaterDifferences: count,
      coverReadbackMismatches: count,
    })
  )
);

const marker = "[MapGen] generation complete ";

function entries(tail: FileTail | null) {
  if (!tail) return [];
  const lines = new TextDecoder().decode(tail.bytes).split(/\r?\n/);
  if (tail.truncated) lines.shift();
  if (lines.pop()) return [];
  return lines.flatMap((line) => {
    const match = /^\[(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)\]\s+(.+)$/.exec(line);
    return match ? [{ at: match[1], text: match[2] }] : [];
  });
}

/** Bracket the observations with the selection log. Never splice two load attempts. */
export function inspectMapGeneration(files: ReadFiles, directory: string) {
  return Effect.gen(function* () {
    const path = yield* Path.Path;
    const read = (name: string) => files.tail(path.join(directory, "Logs", name + ".log"), 2 ** 20);
    const before = yield* read("Modding");
    if (!before) return null;
    const core = yield* read("GameCore");
    const scripting = yield* read("Scripting");
    const after = yield* read("Modding");
    if (
      !after ||
      after.revision !== before.revision ||
      after.truncated !== before.truncated ||
      after.bytes.length !== before.bytes.length ||
      !after.bytes.every((value, i) => value === before.bytes[i])
    )
      return null;
    return interpretGeneration(before, core, scripting);
  }).pipe(
    Effect.catch((error) =>
      error.reason === "changed" ? Effect.succeed(null) : Effect.fail(error)
    )
  );
}

export type Generation = ReturnType<typeof interpretGeneration>;

/** Log facts only. A map selection starts a new window even if generation never ran. */
function interpretGeneration(
  selectionLog: FileTail,
  coreLog: FileTail | null,
  scriptingLog: FileTail | null
) {
  const selections = entries(selectionLog).filter(({ text }) => text.startsWith("Map Script:"));
  const selection = selections.at(-1);
  if (!selection) return null;
  const selectedAt = selection.at;
  const script = selection.text.slice("Map Script:".length).trim();
  if (!script || /\p{Cc}/u.test(script) || selections.at(-2)?.at === selectedAt) return null;

  const core = entries(coreLog).filter(({ at }) => at >= selectedAt);
  const missingStarts = core.length
    ? core.flatMap(({ text }) => {
        const match = /^Player (\d+) lacks a starting location$/.exec(text);
        return match ? [Number(match[1])] : [];
      })
    : null;
  const events = entries(scriptingLog).filter(({ at }) => at >= selectedAt);
  const contexts = events.flatMap(({ text }, i) =>
    /^Creating Context -\s+MapGeneration$/.test(text) ? [i] : []
  );
  const end = events.findIndex(({ text }) => /^Destroying Context -\s+MapGeneration$/.test(text));
  const generation =
    contexts.length === 1 && end > contexts[0] ? events.slice(contexts[0], end) : [];
  const scriptError =
    generation
      .find(({ text }) => /^(Uncaught |Map generation failed:)/.test(text))
      ?.text.replace(/\p{Cc}/gu, " ")
      .slice(0, 240) ?? null;
  const reports = generation.filter(({ text }) => text.startsWith(marker));
  const summary =
    reports.length === 1 ? Option.getOrNull(decode(reports[0].text.slice(marker.length))) : null;
  return { selectedAt, script, summary, scriptError, missingStarts };
}
