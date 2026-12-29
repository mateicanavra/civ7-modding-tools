import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { Config, Parser } from "@oclif/core";
import { normalizeArgv } from "@oclif/core/help";

const manifest = fileURLToPath(new URL("../../package.json", import.meta.url));
const { name } = JSON.parse(readFileSync(manifest, "utf8"));
const config = await Config.load({
  root: dirname(manifest),
  devPlugins: false,
  userPlugins: false,
});
const { topics }: { topics: { family: string; commands: string[] }[] } = await Bun.stdin.json();
const shortcuts = new Set(topics.flatMap((topic) => topic.commands));
const parsed: string[] = [];

for (const shortcut of shortcuts) {
  const [id, ...argv] = normalizeArgv(config, shortcut.split(" "));
  const registered = config.findCommand(id, { must: true });
  assert.equal(registered.pluginName, name, shortcut);
  const command = await registered.load();
  // This shortcut names the command. Its two values come from the caller.
  if (id === "game:play:unit:move-preview") {
    assert.equal(argv.length, 0, shortcut);
    assert.equal(command.flags["unit-id"].required, true, shortcut);
    assert.equal(command.flags.destination.required, true, shortcut);
    argv.push("--unit-id", '{"owner":0,"id":7,"type":26}', "--destination", "1,5");
  }
  const { flags } = await Parser.parse(argv, {
    args: command.args,
    flags: command.flags,
    strict: command.strict,
  });
  if (id === "game:play:topics") {
    assert.ok(
      topics.some((topic) => topic.family === flags.family),
      shortcut
    );
  }
  parsed.push(shortcut);
}

console.log(JSON.stringify(parsed));
