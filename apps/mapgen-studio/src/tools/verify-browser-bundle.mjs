import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const appRoot = resolve(import.meta.dir, "../..");
const distRoot = resolve(appRoot, "dist");

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name);
    const st = statSync(abs);
    if (st.isDirectory()) out.push(...walk(abs));
    else out.push(abs);
  }
  return out;
}

function fail(message) {
  console.error(`[mapgen-studio] ${message}`);
  process.exit(1);
}

try {
  const files = walk(distRoot).filter((p) => p.endsWith(".js") || p.endsWith(".mjs"));
  if (!files.length) fail(`no JS files found under ${distRoot} (did you run \`bun run build\`?)`);

  if (!files.some((path) => /pipeline\.worker-.+\.js$/.test(path))) fail("Missing preview worker");
  const forbidden = [
    { label: "test instrumentation", pattern: /\b(?:createMockAdapter|MockAdapter)\b/ },
    { label: "daemon credentials", pattern: /CIV7_LOCAL_API_TOKEN/ },
    {
      label: "/base-standard/ imports",
      pattern: /\b(?:import\s*(?:\(|["'])|from\s*["'])\/base-standard\//,
    },
    { label: "Civ7 engine globals", pattern: /\bGameplayMap\b/ },
    { label: "Node builtins", pattern: /["']node:(?:fs|path|process|crypto)(?:\/[^"']+)?["']/ },
  ];

  const hits = [];
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    for (const { label, pattern } of forbidden) {
      const match = text.match(pattern);
      if (match) {
        hits.push({ file, label, pattern, match: match[0] });
      }
    }
  }

  if (hits.length) {
    const lines = hits.map((h) => `- ${h.label}: ${h.match} in ${h.file}`);
    fail(`browser bundle contains forbidden references:\n${lines.join("\n")}`);
  }
} catch (e) {
  fail(e instanceof Error ? e.message : String(e));
}

console.log("[mapgen-studio] browser bundle check passed");
