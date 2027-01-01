import fs from "node:fs";
import path from "node:path";
import { Option, Schema } from "effect";
import { DEFAULT_APP_SUPPORT_DIR } from "./local-data.js";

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

// Read just the tail. An attempt whose boundaries have scrolled out is unknown.
function entries(directory: string, name: string) {
  const file = path.join(directory, "Logs", name + ".log");
  if (!fs.lstatSync(file, { throwIfNoEntry: false })?.isFile()) return [];
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const size = fs.fstatSync(fd).size;
    const buffer = Buffer.alloc(Math.min(size, 2 ** 20));
    const n = fs.readSync(fd, buffer, 0, buffer.length, size - buffer.length);
    const lines = buffer.toString("utf8", 0, n).split(/\r?\n/);
    if (size > buffer.length) lines.shift();
    if (lines.pop()) return [];
    return lines.flatMap((line) => {
      const match = /^\[(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)\]\s+(.+)$/.exec(line);
      return match ? [{ at: match[1], text: match[2] }] : [];
    });
  } finally {
    fs.closeSync(fd);
  }
}

/** Log facts only. A map selection starts a new window even if generation never ran. */
export function inspectMapGeneration(directory = DEFAULT_APP_SUPPORT_DIR) {
  const selections = entries(directory, "Modding").filter(({ text }) =>
    text.startsWith("Map Script:")
  );
  const selection = selections.at(-1);
  if (!selection) return null;
  const selectedAt = selection.at;
  const script = selection.text.slice("Map Script:".length).trim();
  if (!script || /\p{Cc}/u.test(script) || selections.at(-2)?.at === selectedAt) return null;

  const core = entries(directory, "GameCore").filter(({ at }) => at >= selectedAt);
  const missingStarts = core.length
    ? core.flatMap(({ text }) => {
        const match = /^Player (\d+) lacks a starting location$/.exec(text);
        return match ? [Number(match[1])] : [];
      })
    : null;
  const events = entries(directory, "Scripting").filter(({ at }) => at >= selectedAt);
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
