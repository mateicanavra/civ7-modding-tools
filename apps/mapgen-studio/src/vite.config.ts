import { isBuiltin } from "node:module";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { type ConfigEnv, defineConfig, normalizePath, type Plugin } from "vite";

import { editorModule } from "../web.js";
import { pairedProxy, studioHost, studioProxy } from "./proxy.js";

const STUDIO_DEV_PORT = parsePort(process.env.STUDIO_DEV_PORT, 5173, "STUDIO_DEV_PORT");

function parsePort(value: string | undefined, fallback: number, label: string): number {
  if (value === undefined) return fallback;
  const port = Number(value);
  if (!Number.isInteger(port) || port <= 0 || port > 65_535) {
    throw new Error(`${label} must be an integer from 1 to 65535: ${value}`);
  }
  return port;
}

// Check resolved build inputs before Vite can replace Node imports with browser stubs.
function browserBoundary(target: "editor" | "preview"): Plugin {
  return {
    name: `studio:${target}-boundary`,
    apply: "build",
    enforce: "pre",
    generateBundle(_, bundle) {
      // Config discovery can run before MapGen Core has emitted its authoring entry.
      const authoring = normalizePath(
        fileURLToPath(import.meta.resolve("@civ7/mapgen-core/authoring"))
      );
      for (const chunk of Object.values(bundle)) {
        if (
          chunk.type === "chunk" &&
          Object.entries(chunk.modules).some(
            ([id, module]) =>
              module.renderedLength > 0 &&
              (/mock-adapter|\/test\//.test(id) ||
                module.renderedExports.includes("createMockAdapter"))
          )
        ) {
          this.error(`Studio ${target} bundled test instrumentation.`);
        }
      }
      // Inspect rendered modules, not just the import the editor spelled. A
      // catalog re-export or lazy chunk can pull in a complete executable.
      const constructsRecipe = Object.values(bundle).some(
        (chunk) =>
          chunk.type === "chunk" &&
          chunk.modules[authoring]?.renderedExports.includes("createRecipe")
      );
      if (target === "preview" && !constructsRecipe) {
        this.error("The preview worker has no map recipe.");
      }
      if (target === "editor" && constructsRecipe) {
        this.error(
          "Studio editor bundled MapGen createRecipe. Use catalog data in the editor and execute recipes in preview."
        );
      }
    },
    resolveId(id, importer) {
      if (
        isBuiltin(id) ||
        id.startsWith("node:") ||
        id.startsWith("bun:") ||
        /^@civ7\/(?:studio-server|studio-contract|control-orpc|direct-control)(?:$|\/)/.test(id)
      ) {
        this.error(`Studio ${target} cannot import ${id} from ${importer}`);
      }
      if (
        target === "preview" &&
        /^(?:@orpc\/|@civ7\/(?:studio-|local-api)|@civ7\/mapgen-studio-ui(?:$|\/))/.test(id)
      ) {
        this.error(`Studio preview cannot import ${id} from ${importer}`);
      }
    },
  };
}

function localHost({ command, mode, isPreview }: ConfigEnv) {
  if (command !== "serve") return false;
  if (isPreview && mode === "local-studio") return studioHost(pairedProxy());
  const token = process.env.CIV7_LOCAL_API_TOKEN;
  if (isPreview && mode === "authoring" && !/^[!-~]+$/.test(token ?? ""))
    throw new Error("Studio authoring requires CIV7_LOCAL_API_TOKEN on the host.");
  return token !== undefined && studioHost(studioProxy(process.env));
}

/** Load the editor selected by the application and enforce separate editor and worker imports. */
export default defineConfig(async (env) => ({
  preview: {
    host: "127.0.0.1",
    cors: false,
    strictPort: true,
    ...(env.mode === "local-studio" && { port: STUDIO_DEV_PORT }),
  },
  root: fileURLToPath(new URL(".", import.meta.url)),
  plugins: [browserBoundary("editor"), react(), tailwindcss(), localHost(env)],
  // The first Run starts a separate module graph. Scan it alongside the editor
  // so late dependency optimization cannot reload the page mid-preview.
  optimizeDeps: {
    entries: [
      "index.html",
      "../../../plugins/web/app/mapgen-studio/src/browser-runner/pipeline.worker.ts",
    ],
  },
  worker: { format: "es" as const, plugins: () => [browserBoundary("preview")] },
  resolve: {
    alias: [
      {
        find: "virtual:studio-editor",
        replacement: fileURLToPath(import.meta.resolve(await editorModule())),
      },
      {
        find: "@",
        replacement: fileURLToPath(
          new URL("../../../plugins/web/app/mapgen-studio/src", import.meta.url)
        ),
      },
      ...(env.command === "serve"
        ? [
            {
              find: "@civ7/mapgen-viz",
              replacement: fileURLToPath(
                new URL("../../../packages/mapgen-viz/src/index.ts", import.meta.url)
              ),
            },
            // DEV-ONLY source alias (DESIGN.md §2 adjudication 7): HMR against
            // the UI package's source barrel; the production build resolves
            // dist via the exports map so the shipped app consumes the real
            // artifact. MUST stay an exact-match regex: string aliases also
            // capture subpaths, and the package's `theme.css`/`fonts.css` are
            // runtime `@import`s in src/index.css that must keep resolving
            // through the exports map (a string key rewrites them under
            // src/index.ts and 500s the dev stylesheet).
            {
              find: /^@civ7\/mapgen-studio-ui$/,
              replacement: fileURLToPath(
                new URL("../../../packages/mapgen-studio-ui/src/index.ts", import.meta.url)
              ),
            },
          ]
        : []),
    ],
  },
  build: {
    outDir: "../dist",
    emptyOutDir: true,
    sourcemap: true,
  },
  server: {
    host: "127.0.0.1",
    cors: false,
    port: STUDIO_DEV_PORT,
    strictPort: true,
    watch: {
      ignored: [
        "**/plugins/**/dist/**",
        "**/apps/swooper-physics-map-mod/dist/**",
        "**/packages/*/dist/**",
        "**/packages/*/types/**",
      ],
    },
  },
}));
