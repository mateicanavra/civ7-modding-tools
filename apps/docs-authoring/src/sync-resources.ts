import path from "node:path";
import { stageResourceFiles } from "@civ7/plugin-files";
import { siteRoot } from "./site.js";

async function sync() {
  if (process.env.DOCS_ENABLE_RESOURCES !== "1") {
    console.log("Skipping optional documentation resources. Enable with DOCS_ENABLE_RESOURCES=1.");
    return;
  }
  const projectRoot = path.resolve(siteRoot, "../..");
  const result = await stageResourceFiles({
    projectRoot,
    siteRoot,
    source: path.join(projectRoot, ".civ7/outputs/resources"),
    archive: path.join(projectRoot, ".civ7/outputs/archives/civ7-official-resources.zip"),
    publicDir: path.join(siteRoot, "public/civ7-official"),
  });
  if (result === "missing") {
    throw new Error("DOCS_ENABLE_RESOURCES=1 requires a local archive or initialized resources.");
  }
  console.log("Prepared documentation resources from " + result + ".");
}

sync().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
