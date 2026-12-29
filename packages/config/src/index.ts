import { type ParseError, parse, printParseErrorCode } from "jsonc-parser";
import { Errors } from "typebox/schema";
import schema from "./civ.config.schema.json" with { type: "json" };

export const DEFAULT_OUTPUT_BASE_DIR = ".civ7/outputs";
export const DEFAULT_ZIP_DIR = "archives";
export const DEFAULT_UNZIP_DIR = "extracted";
export const DEFAULT_RESOURCE_DIR = "resources";
export const DEFAULT_GRAPH_DIR = "graph";
export const DEFAULT_ARCHIVE_NAME = "civ7-official-resources.zip";
export const DEFAULT_INSTALL_DIR_DARWIN =
  "~/Library/Application Support/Steam/steamapps/common/Sid Meier's Civilization VII/CivilizationVII.app/Contents/Resources";
export const DEFAULT_INSTALL_DIR_WIN32 =
  "C:\\Program Files (x86)\\Steam\\steamapps\\common\\Sid Meier's Civilization VII\\Base";

type Outputs = {
  baseDir?: string;
  zip?: { dir?: string; name?: string };
  unzip?: { dir?: string };
  graph?: { dir?: string };
};

type ResourceConfig = {
  inputs?: { installDir?: string };
  src_path?: string;
  outputs?: Outputs;
  profiles?: Record<
    string,
    {
      description?: string;
      outputs?: Outputs;
      zip?: { include?: string[]; exclude?: string[] };
    }
  >;
};

function assertConfig(value: unknown): asserts value is ResourceConfig {
  const [valid, errors] = Errors(schema, value);
  if (!valid) {
    const first = errors[0];
    throw new Error(`Invalid resource config at ${first.instancePath || "/"}: ${first.message}`);
  }
}

/** Read one JSONC document. A partial parse must never decide where to write. */
export function parseResourceConfig(text: string): ResourceConfig {
  const errors: ParseError[] = [];
  const parsed: unknown = parse(text, errors, { allowTrailingComma: true });
  if (errors.length) {
    const { error, offset } = errors[0];
    throw new Error(`Invalid JSONC at offset ${offset}: ${printParseErrorCode(error)}`);
  }
  assertConfig(parsed);
  return parsed;
}

/** Select each setting once, before the caller binds paths or starts an archive. */
export function resolveResourceProfile(
  config: ResourceConfig,
  {
    platform,
    profile = "default",
    installDir,
  }: {
    platform: string;
    profile?: string;
    installDir?: string;
  }
) {
  const selected =
    config.profiles && Object.hasOwn(config.profiles, profile)
      ? config.profiles[profile]
      : undefined;
  const local = selected?.outputs;
  const global = config.outputs;
  const systemDefault =
    platform === "darwin"
      ? DEFAULT_INSTALL_DIR_DARWIN
      : platform === "win32"
        ? DEFAULT_INSTALL_DIR_WIN32
        : "";
  const include = selected?.zip?.include ?? [];
  const extracted = local?.unzip?.dir ?? global?.unzip?.dir;
  return {
    name: profile,
    found: selected !== undefined,
    installDir: installDir || config.inputs?.installDir || config.src_path || systemDefault,
    baseDir: local?.baseDir ?? global?.baseDir ?? DEFAULT_OUTPUT_BASE_DIR,
    zipDir: local?.zip?.dir ?? global?.zip?.dir ?? DEFAULT_ZIP_DIR,
    zipName: local?.zip?.name ?? global?.zip?.name ?? DEFAULT_ARCHIVE_NAME,
    unzipDir: extracted ?? DEFAULT_UNZIP_DIR,
    resourceDir: extracted ?? DEFAULT_RESOURCE_DIR,
    graphDir: local?.graph?.dir ?? global?.graph?.dir ?? DEFAULT_GRAPH_DIR,
    include: [...include],
    exclude: include.length ? [] : [...(selected?.zip?.exclude ?? [])],
  };
}

/** Use the same seed directory for graph producers and consumers. */
export function graphSeedDirectory(seed: string): string {
  const name = seed.replace(/[^A-Za-z0-9_\-:.]/g, "_");
  if (!name || name === "." || name === "..") throw new Error("Expected a graph seed.");
  return name;
}
