import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { readerModule } from "../web.js";

export default defineConfig(async () => ({
  root: fileURLToPath(new URL(".", import.meta.url)),
  base: "./",
  publicDir: false as const,
  resolve: {
    alias: { "virtual:atlas-reader": fileURLToPath(import.meta.resolve(await readerModule())) },
  },
  build: { outDir: "../dist", emptyOutDir: true },
}));
