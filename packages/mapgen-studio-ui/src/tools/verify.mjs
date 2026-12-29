// Habitat's required policy checks scheduling; this target checks the built artifacts.
//
// Asserts the built package still honors its published contract:
//   1. dist/index.js exists and carries at least EXPECTED_MIN_EXPORTS named
//      exports (the floor RISES as each extraction branch lands components —
//      currently: 46 components + TooltipProvider + library exports).
//   2. No Studio wire contract or server dependency in JavaScript or declarations.
//   3. dist/styles.css ships the dark-default `:root, .dark` token block AND
//      the `.light` block (the single-source theme survived the compile).
//   4. The fonts seam is intact: dist/fonts.css + every font file it
//      references present in dist/fonts/.
//   5. dist/types/index.d.ts exists (the strict tsc tree emit ran).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const pkgRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dist = (p) => join(pkgRoot, "dist", p);

// The floor is recounted from the built public barrel whenever the vocabulary
// changes. C1 adds SegmentedControl while retiring the unused Tabs and
// ScrollArea families, leaving 99 runtime exports. Type-only exports do not
// contribute to this number.
const EXPECTED_MIN_EXPORTS = 99;

const failures = [];
const assert = (cond, msg) => {
  if (!cond) failures.push(msg);
};

// 1 + 2 — JS artifact and its import discipline
assert(existsSync(dist("index.js")), "dist/index.js missing — tsup did not run");
if (existsSync(dist("index.js"))) {
  const entry = await import(dist("index.js"));
  const exportCount = Object.keys(entry).length;
  assert("MapConfigSaveDialog" in entry, "dist/index.js lacks MapConfigSaveDialog");
  assert(
    exportCount >= EXPECTED_MIN_EXPORTS,
    `dist/index.js has ${exportCount} exports, expected >= ${EXPECTED_MIN_EXPORTS}`
  );
}
for (const file of readdirSync(dist("."), { recursive: true })) {
  if (file.startsWith(join("storybook", "/"))) continue;
  if (!/\.(?:[mc]?js|d\.[mc]?ts)$/.test(file)) continue;
  const code = readFileSync(dist(file), "utf8");
  for (const dependency of ["@civ7/local-api", "@civ7/studio-contract", "@civ7/studio-server"]) {
    assert(!code.includes(dependency), `dist/${file} references ${dependency}`);
  }
}

// 3 — theme contract in the compiled stylesheet
if (existsSync(dist("styles.css"))) {
  const css = readFileSync(dist("styles.css"), "utf8");
  assert(
    /:root,\s*\.dark\s*\{/.test(css),
    "dist/styles.css lacks the dark-default `:root, .dark` token block"
  );
  assert(/\.light\s*\{/.test(css), "dist/styles.css lacks the `.light` token block");
} else {
  failures.push("dist/styles.css missing — tailwind CLI did not run");
}

// 4 — fonts seam
if (existsSync(dist("fonts.css"))) {
  const fontsCss = readFileSync(dist("fonts.css"), "utf8");
  const refs = [...fontsCss.matchAll(/url\(\.\/fonts\/([^)]+)\)/g)].map((m) => m[1]);
  assert(refs.length > 0, "dist/fonts.css has no font references");
  for (const file of new Set(refs)) {
    assert(existsSync(dist(join("fonts", file))), `dist/fonts/${file} referenced but missing`);
  }
} else {
  failures.push("dist/fonts.css missing — copy-fonts did not run");
}

// 5 — declaration tree, including the `./types` export condition's exact target
assert(
  existsSync(dist("types/index.d.ts")),
  "dist/types/index.d.ts missing — strict dts emit did not run"
);
assert(
  existsSync(dist("types/types/index.d.ts")),
  "dist/types/types/index.d.ts missing — the `./types` export condition dangles"
);

if (failures.length > 0) {
  console.error("verify: FAILED");
  for (const f of failures) console.error(`  ✖ ${f}`);
  process.exit(1);
}
console.log("verify: artifact contract OK");
