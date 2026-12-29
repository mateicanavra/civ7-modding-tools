import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import { describe, expect, test } from "vitest";

const repoRoot = resolve(fileURLToPath(new URL(".", import.meta.url)), "../../../..");
const api = "packages/civ7-game-api";
const wire = "packages/civ7-controller-wire";
const controller = "services/civ7-controller";
const eslint = new ESLint({
  cwd: repoRoot,
  overrideConfigFile: resolve(repoRoot, "eslint.config.mjs"),
});

async function messageIds(project: string, source: string): Promise<readonly (string | null)[]> {
  const [result] = await eslint.lintText(source, {
    filePath: resolve(repoRoot, project, "src/__runtime_probe__.ts"),
  });
  return result?.messages.map((message) => message.messageId ?? null) ?? [];
}

describe("Civ7 V8 project boundary", () => {
  test("admits project-local production imports", async () => {
    await expect(messageIds(api, 'export { catalog } from "./catalog.js";')).resolves.toEqual([]);
  });

  test.each([api, wire, controller])(
    "%s refuses imports outside the V8 closure",
    async (project) => {
      await expect(messageIds(project, 'import "@civ7/map-policy";')).resolves.toContain(
        "onlyTagsConstraintViolation"
      );
    }
  );

  test("admits only the Controller's service dependencies and the wire codec", async () => {
    await expect(
      messageIds(controller, 'import "@orpc/server"; import "@civ7/controller-wire/values";')
    ).resolves.toEqual([]);
    await expect(messageIds(wire, 'import "typebox/value";')).resolves.toEqual([]);
  });

  test.each([
    [api, "typebox"],
    [wire, "@orpc/server"],
    [wire, "typebox/guard"],
    [controller, "@orpc/server/fetch"],
    [controller, "effect"],
  ])("%s refuses the vendor entry %s", async (project, vendor) => {
    await expect(messageIds(project, `import "${vendor}";`)).resolves.toContain(
      "bannedExternalImportsViolation"
    );
  });
});
