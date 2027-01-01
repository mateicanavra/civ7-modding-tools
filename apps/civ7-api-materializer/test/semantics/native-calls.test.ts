import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { expect, test } from "vitest";
import { projectNativeCalls } from "../../src/native-calls.js";

const rootId = "/core/ui/menu.js";
const shared = "/core/ui-next/shared.js";
const game = "/base-standard/ui/game.js";

async function fixture(onFinished: (cleanup: () => Promise<void>) => void) {
  const root = await mkdtemp(join(tmpdir(), "civ7-ui-calls-"));
  onFinished(() => rm(root, { recursive: true, force: true }));
  const write = async (id: string, text: string) => {
    const path = join(root, "Base/modules", id);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, text);
  };
  const compiledPath = "Base/modules" + shared;
  const source = {
    compiledPath,
    mapPath: compiledPath + ".map",
    sourcePath: "Base/modules/core/ui-next/shared.tsx",
    sourceKind: "tsx" as const,
    sourceText: 'const view = <button onClick={() => engine.call("mappedOnly")}/>;',
  };
  const catalog = {
    compiledModuleIds: [game, "/core/maps/other.js", shared, rootId, "/core/ui/other.js"].sort(),
    declarationModuleIds: [shared],
    sourceMaps: { embeddedTypeScriptSources: [source] },
  };
  const realms = {
    shell: { roots: [{ virtualId: rootId }], moduleIds: [rootId] },
    game: { roots: [{ virtualId: game }], moduleIds: [game] },
  };
  await write(rootId, 'import "../ui-next/shared.js"; engine.call("exit");');
  await write(game, 'export * from "#core/ui-next/shared.js";');
  await write(shared, 'import "./shared.js";\nNetwork.loadGame(entry, server);');
  await write("/core/ui/other.js", "UI.canExitToDesktop();");
  return { read: () => projectNativeCalls(root, catalog, realms), write };
}

test("keeps shipped and embedded calls separate across static and declaration reach", async ({
  onTestFinished,
}) => {
  const { read, write } = await fixture(onTestFinished);
  const calls = await read();
  expect(calls).toMatchObject({ shippedFiles: 4, embeddedFiles: 1 });
  expect(calls.modules.map((m) => m.id)).toEqual([shared, rootId, "/core/ui/other.js"]);
  expect(calls.modules[0]).toMatchObject({
    staticImports: "both",
    declarations: "neither",
    shipped: [
      {
        receiver: "Network",
        member: "loadGame",
        argumentCount: 2,
        operandCount: 2,
        line: 2,
        column: 1,
      },
    ],
    embedded: [{ selector: "mappedOnly", resultUse: "returned" }],
  });
  expect(calls.modules[1]).toMatchObject({
    staticImports: "shell",
    declarations: "shell",
    shipped: [{ selector: "exit", argumentCount: 1, operandCount: 0, resultUse: "discarded" }],
    source: null,
    embedded: [],
  });
  expect(calls.modules[2]?.staticImports).toBe("neither");
  expect(await read()).toEqual(calls);
  await write(rootId, 'import("../ui-next/shared.js"); engine.call("exit", true);');
  const changed = await read();
  expect(changed.modules[0]?.staticImports).toBe("game");
  expect(changed.modules[1]?.shipped[0]?.operandCount).toBe(1);
});

test("never promotes dynamic selectors, spreads, text or shadowed names to literal signatures", async ({
  onTestFinished,
}) => {
  const { read, write } = await fixture(onTestFinished);
  await write(
    rootId,
    [
      'import { Network } from "./local.js"; Network.restartGame();',
      "function f(UI) { UI.canExitToDesktop(); }",
      'const text = "engine.call(fake)"; // UI.canSkipMovies()',
      "const other = { UI }; other.UI.notifyUIReady();",
      "if (UI.canExitToDesktop()) engine.call(selector, 0);",
      "async function quit() { await engine.call(`quit`, ...args); }",
      "function save() { return NetworkAlias.saveGame(arg); }",
      "function begin() { return UI.notifyUIReady(); }",
    ].join("\n")
  );
  const menu = (await read()).modules.find((m) => m.id === rootId);
  expect(menu?.shipped).toMatchObject([
    { receiver: "UI", member: "canExitToDesktop", argumentCount: 0, resultUse: "expression" },
    {
      receiver: "engine",
      selector: null,
      selectorSyntax: "Identifier",
      operandCount: 1,
      operandSyntax: ["NumericLiteral"],
    },
    { selector: "quit", argumentCount: null, operandCount: null, resultUse: "awaited" },
    { member: "notifyUIReady", resultUse: "returned" },
  ]);
});

test("refuses invalid UI syntax instead of reporting missing observations", async ({
  onTestFinished,
}) => {
  const { read, write } = await fixture(onTestFinished);
  await write(rootId, 'engine.call("unfinished"');
  await expect(read()).rejects.toThrow(/Invalid App UI source.*menu.js/);
});
