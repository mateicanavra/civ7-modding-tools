import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

test("static release contains only the shell and relative reader assets", () => {
  const html = readFileSync("dist/index.html", "utf8");
  const paths = [...html.matchAll(/(?:src|href)="\.\/(assets\/[^"]+)"/g)].map((m) => m[1]);
  assert.equal(paths.length, 2);
  assert.deepEqual(
    readdirSync("dist", { recursive: true }).sort(),
    ["index.html", "assets", ...paths].sort()
  );
  const script = paths.find((path) => path.endsWith(".js"));
  assert.ok(script && paths.some((path) => path.endsWith(".css")));
  assert.match(readFileSync("dist/" + script, "utf8"), /books\/index\.md/);
});
