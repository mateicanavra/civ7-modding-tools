/**
 * Quarantined ESLint config for the IMPORT LAYER only (habitat-boundary-tags).
 *
 * Exactly one rule lives here: @nx/enforce-module-boundaries, enforcing the
 * dependency-constraint table of docs/projects/habitat-harness/taxonomy.md §3
 * over project-plane tags in each project's Nx metadata. Nothing else may be
 * added to this config (FRAME hard core #2: one owner per layer — syntax
 * rules belong to GritQL, hygiene to Biome).
 *
 * Habitat schedules check:boundaries per owner through Nx.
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
    allowedExternalImports: [
      "@habitat-ai/sdk/service/schema",
      "@orpc/contract",
      "@orpc/server",
      "typebox",
      "typebox/value",
    ],
  },
  {
    sourceTag: "role:official-api",
    onlyDependOnLibsWithTags: [],
    allowedExternalImports: [],
  },
  {
    sourceTag: "role:controller-wire",
    onlyDependOnLibsWithTags: [],
    allowedExternalImports: ["typebox", "typebox/value"],
  },
  { sourceTag: "role:controller-binding", onlyDependOnLibsWithTags: ["role:controller-wire"] },
  {
    sourceTag: "role:mapgen-catalog",
    onlyDependOnLibsWithTags: [
      "kind:mod",
      "kind:library",
      "kind:engine",
      "kind:adapter",
      "role:mapgen-game",
    ],
  },
  {
    sourceTag: "role:mapgen-game",
    onlyDependOnLibsWithTags: ["kind:engine", "kind:adapter", "kind:library"],
  },
  {
    sourceTag: "role:map-realization",
    onlyDependOnLibsWithTags: [
      "role:mapgen-game",
      "kind:mod",
      "kind:engine",
      "kind:adapter",
      "kind:library",
      "kind:plugin",
    ],
  },
  { sourceTag: "kind:adapter", onlyDependOnLibsWithTags: ["kind:library"] },
  { sourceTag: "kind:engine", onlyDependOnLibsWithTags: ["kind:adapter", "kind:library"] },
  {
    sourceTag: "kind:mapgen-tool",
    onlyDependOnLibsWithTags: ["kind:engine", "kind:library"],
  },
  { sourceTag: "kind:plugin", onlyDependOnLibsWithTags: ["kind:plugin", "kind:library"] },
  {
    sourceTag: "kind:cli-topic-plugin",
    onlyDependOnLibsWithTags: [
      "role:mapgen-catalog",
      "kind:sdk",
      "kind:engine",
      "kind:mapgen-tool",
      "kind:adapter",
      "kind:library",
      "kind:plugin",
      "role:play",
      "role:local-api",
      "type:resource",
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
    sourceTag: "type:service",
    onlyDependOnLibsWithTags: ["kind:library", "role:controller-wire", "role:play"],
  },
  { sourceTag: "role:play", onlyDependOnLibsWithTags: ["role:controller-wire"] },
  {
    sourceTag: "role:civ7-operations",
    onlyDependOnLibsWithTags: ["kind:library", "role:play"],
  },
  {
    sourceTag: "role:local-api",
    onlyDependOnLibsWithTags: ["kind:library", "kind:engine", "role:civ7-operations", "role:play"],
  },
  {
    sourceTag: "role:web-plugin",
    onlyDependOnLibsWithTags: [
      "role:mapgen-catalog",
      "kind:library",
      "kind:engine",
      "kind:adapter",
      "kind:mod",
      "role:local-api",
    ],
    bannedExternalImports: [
      "@habitat-ai/sdk/plugins/server",
      "@habitat-ai/sdk/plugins/server/**",
      "@habitat-ai/sdk/runtime/**",
      "@orpc/server",
      "@orpc/server/**",
      "@orpc/effect",
      "@orpc/effect/**",
    ],
  },
  {
    // All authored map packages consume the portable definition API.
    sourceTag: "kind:mod",
    onlyDependOnLibsWithTags: [
      "role:mapgen-game",
      "kind:sdk",
      "kind:engine",
      "kind:mapgen-tool",
      "kind:adapter",
      "kind:library",
      "kind:plugin",
    ],
  },
  {
    sourceTag: "kind:app",
    onlyDependOnLibsWithTags: [
      "role:mapgen-catalog",
      "kind:sdk",
      "kind:engine",
      "kind:mapgen-tool",
      "kind:adapter",
      "kind:library",
      "kind:plugin",
      "kind:cli-topic-plugin",
      "role:controller-binding",
      "role:controller-wire",
      "role:local-api",
      "role:web-plugin",
      "type:service",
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
  "./model/**",
  "./nx-plugin.ts",
  "./providers/**",
  "./resources/**",
  "./service/**",
  "../../service/model/rules/dto/registry.schema.ts",
  "../../host/**",
  "../../rules/**",
];

// Keep map-specific dependencies local to their consumers. Studio and
// the CLI share the app tag but cannot load either game implementation.
function withMapRole(tag, role) {
  return depConstraints.map((constraint) =>
    constraint.sourceTag === tag
      ? { ...constraint, onlyDependOnLibsWithTags: [...constraint.onlyDependOnLibsWithTags, role] }
      : constraint
  );
}

function boundaries(constraints = depConstraints, ...virtualModules) {
  return {
    "@nx/enforce-module-boundaries": [
      "error",
      {
        enforceBuildableLibDependency: false,
        // Habitat checks same-project imports. Nx owns the project graph.
        allowCircularSelfDependency: true,
        allow: [...allow, ...virtualModules],
        depConstraints: constraints,
      },
    ],
  };
}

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
      "apps/playground/example-generated-mod/**",
      ".nx/**",
      ".scratch/**",
      ".civ7/**",
      "apps/docs/public/**",
    ],
  },
  {
    files: ["**/*.ts", "**/*.tsx", "**/*.mts", "**/*.cts"],
    languageOptions: { parser: tsParser },
    plugins: { "@nx": nxPlugin },
    rules: boundaries(),
  },
  {
    files: ["**/*.js", "**/*.mjs", "**/*.cjs", "**/*.jsx"],
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { "@nx": nxPlugin },
    rules: boundaries(),
  },
  {
    files: [
      "apps/civ7-daemon/{src,test}/**/*.{ts,tsx,mts,cts,js,mjs,cjs,jsx}",
      "apps/swooper-physics-map-mod/{src,test}/**/*.{ts,tsx,mts,cts,js,mjs,cjs,jsx}",
      "apps/orison-heartlands-mod/{src,test}/**/*.{ts,tsx,mts,cts,js,mjs,cjs,jsx}",
    ],
    rules: boundaries(withMapRole("kind:app", "role:map-realization")),
  },
  {
    // Only these game modules use virtual paths supplied by Civilization VII.
    files: ["packages/mapgen-game/src/{adapter,loader,official}.ts"],
    rules: boundaries(depConstraints, "/base-standard/**"),
  },
  {
    // The Controller uses the official type; only its UI mod realizes the module.
    // Nx interprets non-glob entries in allow as regular expressions.
    files: ["services/civ7-controller/src/**/*.ts", "apps/civ7-controller-mod/src/**/*.ts"],
    rules: boundaries(depConstraints, "^/core/ui/context-manager/context-manager\\.js$"),
  },
  {
    // Only assembly renders the installed map. Neither Controller UI realm loads the renderer.
    files: ["apps/civ7-controller-mod/src/build.ts"],
    rules: boundaries(withMapRole("kind:app", "role:map-realization")),
  },
  {
    files: ["packages/civ7-game-api/src/generated/**/*.d.ts"],
    rules: boundaries(
      depConstraints,
      "/base-standard/**",
      "/core/**",
      "^solid-js$",
      "^solid-js/jsx-runtime$"
    ),
  },
];
