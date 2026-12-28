/**
 * Quarantined ESLint config for the IMPORT LAYER only (habitat-boundary-tags).
 *
 * Exactly one rule lives here: @nx/enforce-module-boundaries, enforcing the
 * dependency-constraint table of docs/projects/habitat-harness/taxonomy.md §3
 * over project-plane tags in each project's Nx metadata. Nothing else may be
 * added to this config (FRAME hard core #2: one owner per layer — syntax
 * rules belong to GritQL, hygiene to Biome).
 *
 * Run through Nx so the rule can read the workspace project graph.
 *   nx run civ7-workspace:check:boundaries
 * Locked at adoption: any red edge is a violation, not negotiable debt.
 * Revising the taxonomy is a deliberate change to taxonomy.md + this file
 * together (revision protocol in docs/projects/habitat-harness/taxonomy.md).
 */
import { requireBoundaryGraph } from "@habitat-ai/cli/nx-check";
import nxPlugin from "@nx/eslint-plugin";
import tsParser from "@typescript-eslint/parser";

const depConstraints = [
  {
    sourceTag: "kind:workspace",
    onlyDependOnLibsWithTags: [
      "kind:sdk",
      "kind:engine",
      "kind:mapgen-tool",
      "kind:adapter",
      "kind:control",
      "kind:library",
      "kind:plugin",
      "kind:mod",
      "kind:tooling",
      "type:provider",
      "type:resource",
    ],
  },
  { sourceTag: "kind:library", onlyDependOnLibsWithTags: ["kind:library"] },
  {
    sourceTag: "runtime:civ7-v8",
    onlyDependOnLibsWithTags: ["runtime:civ7-v8"],
    allowedExternalImports: [],
  },
  { sourceTag: "kind:adapter", onlyDependOnLibsWithTags: ["kind:library"] },
  { sourceTag: "kind:engine", onlyDependOnLibsWithTags: ["kind:adapter", "kind:library"] },
  {
    sourceTag: "kind:mapgen-tool",
    onlyDependOnLibsWithTags: ["kind:engine", "kind:library", "kind:control"],
  },
  { sourceTag: "kind:plugin", onlyDependOnLibsWithTags: ["kind:plugin", "kind:library"] },
  {
    sourceTag: "kind:cli-topic-plugin",
    onlyDependOnLibsWithTags: [
      "kind:sdk",
      "kind:engine",
      "kind:mapgen-tool",
      "kind:adapter",
      "kind:library",
      "kind:plugin",
      "kind:control",
      "kind:mod",
    ],
  },
  {
    sourceTag: "kind:package-tool",
    onlyDependOnLibsWithTags: ["kind:library", "kind:plugin"],
  },
  {
    sourceTag: "kind:sdk",
    onlyDependOnLibsWithTags: ["kind:library", "kind:plugin"],
  },
  {
    sourceTag: "kind:control",
    onlyDependOnLibsWithTags: [
      "kind:control",
      "kind:library",
      "kind:adapter",
      "kind:engine",
      "type:resource",
    ],
  },
  {
    sourceTag: "kind:mod",
    onlyDependOnLibsWithTags: [
      "kind:sdk",
      "kind:engine",
      "kind:mapgen-tool",
      "kind:adapter",
      "kind:library",
      "kind:control",
      "kind:plugin",
    ],
  },
  {
    sourceTag: "kind:app",
    onlyDependOnLibsWithTags: [
      "kind:sdk",
      "kind:engine",
      "kind:mapgen-tool",
      "kind:adapter",
      "kind:library",
      "kind:plugin",
      "kind:cli-topic-plugin",
      "kind:control",
      "kind:mod",
      "kind:tooling",
      "type:provider",
      "type:resource",
    ],
  },
  {
    sourceTag: "type:resource",
    onlyDependOnLibsWithTags: ["kind:library"],
  },
  {
    sourceTag: "type:provider",
    onlyDependOnLibsWithTags: ["type:resource", "kind:library"],
  },
  { sourceTag: "kind:tooling", onlyDependOnLibsWithTags: ["kind:tooling", "kind:library"] },
  {
    sourceTag: "habitat:runtime",
    onlyDependOnLibsWithTags: ["habitat:runtime", "habitat:service"],
  },
  {
    sourceTag: "habitat:service",
    onlyDependOnLibsWithTags: ["habitat:runtime", "habitat:service"],
  },
  {
    sourceTag: "habitat:cli",
    onlyDependOnLibsWithTags: ["habitat:runtime", "habitat:service", "habitat:cli"],
  },
  {
    sourceTag: "layer:service-entry",
    onlyDependOnLibsWithTags: ["layer:service-shell", "layer:service-entry"],
  },
  {
    sourceTag: "layer:service-shell",
    onlyDependOnLibsWithTags: [
      "habitat:runtime",
      "layer:service-model",
      "layer:service-module",
      "layer:resource-provider",
    ],
  },
  {
    sourceTag: "layer:service-module",
    onlyDependOnLibsWithTags: [
      "layer:service-shell",
      "layer:service-model",
      "layer:resource-provider",
    ],
  },
  {
    sourceTag: "layer:service-model",
    onlyDependOnLibsWithTags: ["layer:service-model", "layer:resource-provider"],
  },
  {
    sourceTag: "layer:resource-provider",
    onlyDependOnLibsWithTags: ["layer:resource-provider", "layer:service-model"],
  },
];

const allow = [
  "/base-standard/**",
  "./model/**",
  "./nx-plugin.ts",
  "./providers/**",
  "./resources/**",
  "./service/**",
  "../../../../resources/**",
  "../../service/model/rules/dto/registry.schema.ts",
  "../../host/**",
  "../../rules/**",
];

export default [
  requireBoundaryGraph(),
  {
    linterOptions: {
      noInlineConfig: true,
      reportUnusedDisableDirectives: "off",
      reportUnusedInlineConfigs: "off",
    },
  },
  {
    ignores: [
      "**/dist/**",
      "**/node_modules/**",
      // Both mod and types are also authored directory names.
      "mods/mod-swooper-civ-dacia/mod/**",
      "apps/playground/example-generated-mod/**",
      ".nx/**",
      ".scratch/**",
      ".civ7/**",
      "docs/**",
      "apps/docs/public/**",
      "**/*.d.ts",
    ],
  },
  {
    files: ["**/*.ts", "**/*.tsx", "**/*.mts", "**/*.cts"],
    languageOptions: { parser: tsParser },
    plugins: { "@nx": nxPlugin },
    rules: {
      "@nx/enforce-module-boundaries": [
        "error",
        {
          // No buildable-lib split in this workspace (bun-run TS + per-package tsup).
          enforceBuildableLibDependency: false,
          // H3 enforces the project plane. Same-project package-entry imports
          // are left to intra-project Grit/file rules when they matter.
          allowCircularSelfDependency: true,
          // Civ7 engine virtual modules are imported by absolute path by design;
          // WHO may import them is the adapter-boundary rule's concern (grit/H5),
          // not the project-tag plane.
          allow,
          depConstraints,
        },
      ],
    },
  },
  {
    files: ["**/*.js", "**/*.mjs", "**/*.cjs"],
    plugins: { "@nx": nxPlugin },
    rules: {
      "@nx/enforce-module-boundaries": [
        "error",
        {
          enforceBuildableLibDependency: false,
          allowCircularSelfDependency: true,
          allow,
          depConstraints,
        },
      ],
    },
  },
];
