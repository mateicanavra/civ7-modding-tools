import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const r = (p: string) => join(dirname(fileURLToPath(import.meta.url)), p);

export default defineConfig({
  test: {
    environment: "node",
    projects: [
      {
        extends: true,
        root: r("scripts/civ7-resources"),
        test: {
          name: "workspace-resources",
          testTimeout: 30_000,
        },
      },
      {
        extends: true,
        root: r("apps/cli"),
        test: {
          name: "cli",
          testTimeout: 30_000,
          env: {
            // Ensure oclif does not attempt to load dev plugins (like @oclif/plugin-plugins)
            // during tests; treat tests as production to suppress noisy warnings.
            NODE_ENV: "production",
          },
        },
      },
      {
        extends: true,
        root: r("apps/civ7-api-materializer"),
        test: {
          name: "civ7-api-materializer",
          testTimeout: 30_000,
        },
      },
      {
        extends: true,
        root: r("plugins/cli/topics/data"),
        test: {
          name: "cli-data",
          env: {
            NODE_ENV: "production",
          },
        },
      },
      {
        extends: true,
        root: r("plugins/cli/topics/docs"),
        test: {
          name: "cli-docs",
          env: {
            NODE_ENV: "production",
          },
        },
      },
      {
        extends: true,
        root: r("plugins/cli/topics/git-mod"),
        test: {
          name: "cli-git-mod",
          env: {
            NODE_ENV: "production",
          },
        },
      },
      {
        extends: true,
        root: r("plugins/cli/topics/game"),
        test: {
          name: "cli-game",
          testTimeout: 30_000,
          env: {
            NODE_ENV: "production",
          },
        },
      },
      {
        extends: true,
        root: r("plugins/cli/topics/mapgen"),
        test: {
          name: "cli-mapgen",
          testTimeout: 180_000,
          env: {
            NODE_ENV: "production",
          },
        },
      },
      {
        extends: true,
        root: r("packages/config"),
        test: { name: "config" },
      },
      {
        extends: true,
        root: r("apps/civ7-daemon"),
        test: { name: "civ7-daemon" },
      },
      {
        extends: true,
        root: r("packages/sdk"),
        test: { name: "sdk" },
      },
      {
        extends: true,
        root: r("apps/docs-authoring"),
        test: { name: "docs" },
      },
      {
        extends: true,
        root: r("apps/dacia-civ-mod"),
        test: { name: "dacia" },
      },
      {
        extends: true,
        root: r("apps/playground"),
        test: { name: "playground" },
      },
      {
        extends: true,
        root: r("apps/mapgen-studio"),
        // Mounted tests exercise the selected Studio web plugin.
        resolve: {
          alias: [
            { find: "@", replacement: r("plugins/web/app/mapgen-studio/src") },
            {
              find: /^\/mods\/(.+)$/,
              replacement: `${r("mods")}/$1`,
            },
          ],
        },
        test: {
          name: "mapgen-studio",
          testTimeout: 180_000,
        },
      },
      {
        extends: true,
        root: r("packages/mapgen-studio-ui"),
        test: {
          name: "mapgen-studio-ui",
          environment: "jsdom",
        },
      },
      {
        extends: true,
        root: r("packages/plugin-files"),
        test: { name: "plugin-files" },
      },
      {
        extends: true,
        root: r("packages/civ7-mod-format"),
        test: { name: "civ7-mod-format" },
      },
      {
        extends: true,
        root: r("packages/civ7-mod-install"),
        test: { name: "civ7-mod-install" },
      },
      {
        extends: true,
        root: r("packages/civ7-xml-graph"),
        test: { name: "plugin-graph" },
      },
      {
        extends: true,
        root: r("packages/plugin-git"),
        test: { name: "plugin-git" },
      },
      {
        extends: true,
        root: r("packages/plugin-mods"),
        test: { name: "plugin-mods" },
      },
    ],
  },
});
