import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";

const media = new Map([
  [".js", /^(?:text|application)\/javascript$/],
  [".css", /^text\/css$/],
  [".woff", /^font\/woff$/],
  [".woff2", /^font\/woff2$/],
]);

function inventory(root: string) {
  const files = new Map<string, string>();
  for (const file of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (file.isDirectory()) continue;
    assert(file.isFile(), `Unexpected editor entry: ${file.name}`);
    const path = join(file.parentPath, file.name);
    const route = "/" + relative(root, path).split(sep).join("/");
    files.set(route, createHash("sha256").update(readFileSync(path)).digest("hex"));
  }
  return files;
}

/** Compare the running editor with the original Vite output, independent of the host's selection. */
export async function verifyStudioArtifacts(origin: string, buildRoot: string) {
  const files = inventory(buildRoot);
  const index = readFileSync(join(buildRoot, "index.html"), "utf8");
  assert.doesNotMatch(index, /civ7-studio-rpc|data-authoring/);
  const get = (path: string) =>
    fetch(new URL(path, origin), {
      headers: { accept: "text/html,*/*" },
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
  const contentType = (response: Response) => response.headers.get("content-type")?.split(";")[0];

  for (const path of ["/", "/index.html?direct", "/maps/draft?reload"]) {
    const response = await get(path);
    assert.equal(response.status, 200, path);
    assert.equal(contentType(response), "text/html", path);
    assert.match(response.headers.get("cache-control") ?? "", /\bno-store\b/i, path);
    const html = await response.text();
    const marker = '<meta name="civ7-studio-rpc" content="/rpc" data-authoring>';
    assert(html.replace(marker, "") === index, `Unexpected document changes on ${path}`);
    assert(html.includes(marker), `Missing authoring marker on ${path}`);
  }

  let assets = 0;
  let workers = 0;
  const maps: string[] = [];
  for (const [path, expected] of files) {
    if (path === "/index.html") continue;
    if (path.endsWith(".map")) {
      maps.push(path);
      continue;
    }
    const type = media.get(extname(path));
    assert(path.startsWith("/assets/") && type, `Unclassified editor output: ${path}`);
    const response = await get(path);
    assert.equal(response.status, 200, path);
    assert.match(contentType(response) ?? "", type, path);
    const bytes = new Uint8Array(await response.arrayBuffer());
    assert.equal(createHash("sha256").update(bytes).digest("hex"), expected, path);
    assets++;
    if (/\/pipeline\.worker-.+\.js$/.test(path)) workers++;
  }
  assert.equal(workers, 1, "Expected one preview worker");
  for (const path of [...maps, "/assets/missing.worker.js", "/package.json"]) {
    const response = await get(path);
    await response.body?.cancel();
    assert.equal(response.status, 404, path);
  }
  assert.deepEqual(inventory(buildRoot), files, "Serving Studio changed its build");
  console.log(
    `Studio matched ${assets} assets including the preview worker and withheld ${maps.length} source maps.`
  );
}
