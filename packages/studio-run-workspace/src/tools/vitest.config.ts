import { defineConfig } from "vitest/config";

/** Run the package behavior suite with the package as the working directory. */
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
  },
});
