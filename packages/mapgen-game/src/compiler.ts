import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import resolution from "@civ7/game-api/map-resolution" with { type: "json" };
import { type BuildOptions, build, type Plugin } from "esbuild";

const TYPEBOX_FORMAT_NAMESPACE = "civ7-typebox-format";
const TYPEBOX_URL_NAMESPACE = "civ7-typebox-url";
const TYPEBOX_URL_SPECIFIER = "civ7:typebox-url";
const TYPEBOX_URI_JS_PATH = createRequire(import.meta.url).resolve("uri-js");
const TYPEBOX_FORMAT_MODULE = `
const formats = new Map();

export function Clear() { formats.clear(); }
export function Entries() { return [...formats.entries()]; }
export function Set(format, check) { formats.set(format, check); }
export function Has(format) { return formats.has(format); }
export function Get(format) { return formats.get(format); }
export function Test(format, value) { return formats.get(format)?.(value) ?? true; }
export function Reset() { Clear(); }

export const Format = { Clear, Entries, Set, Has, Get, Test, Reset };
export default Format;
`;
const TYPEBOX_URL_MODULE = `
import * as URI from "uri-js";

class Civ7TypeBoxURL {
  static canParse(input, base) {
    try {
      new Civ7TypeBoxURL(input, base);
      return true;
    } catch {
      return false;
    }
  }

  constructor(input, base) {
    const source = String(input);
    // TypeBox's URN roots are opaque. Reject relative paths so NextUri can
    // apply its own resource-name rule; same-resource fragments still resolve.
    if (/^urn:/i.test(String(base)) && !source.startsWith("#") &&
        !/^[a-z][a-z0-9+.-]*:/i.test(source)) {
      throw new TypeError("Relative reference against a URN");
    }
    const href = base === undefined
      ? URI.serialize(URI.parse(source))
      : URI.resolve(String(base), source);
    const parsed = URI.parse(href);
    if (parsed.error || parsed.scheme === undefined) {
      throw new TypeError(\`Invalid URL: \${source}\`);
    }
    this.href = href;
    this.pathname = parsed.scheme === "urn" ? parsed.nid + ":" + parsed.nss : parsed.path ?? "";
    this.hash = parsed.fragment ? \`#\${parsed.fragment}\` : "";
    Object.freeze(this);
  }

  toString() {
    return this.href;
  }
}

export const TypeBoxURL = typeof globalThis.URL === "function" && typeof globalThis.URL.canParse === "function"
  ? globalThis.URL
  : Civ7TypeBoxURL;
`;
const TYPEBOX_UNICODE_IDENTIFIER_DECLARATION = String.raw`const identifierRegExp = /^[\p{ID_Start}_$][\p{ID_Continue}_$\u200C\u200D]*$/u;`;
const CIV7_ASCII_IDENTIFIER_DECLARATION = "const identifierRegExp = /^[$A-Z_][0-9A-Z_$]*$/i;";
const TYPEBOX_URL_IMPORT = `import { TypeBoxURL as URL } from "${TYPEBOX_URL_SPECIFIER}";`;

function adaptTypeBoxURLSource(path: string, source: string): string {
  const normalizedPath = path.replaceAll("\\", "/");
  const expected = normalizedPath.endsWith("/schema/engine/_stack.mjs")
    ? { constructors: 3, canParse: 1 }
    : normalizedPath.endsWith("/schema/resolve/resolve.mjs")
      ? { constructors: 7, canParse: 0 }
      : undefined;
  if (!expected) {
    throw new Error(`TypeBox URL compatibility received an unsupported module: ${path}`);
  }
  const constructors = source.split("new URL(").length - 1;
  const canParse = source.split("URL.canParse(").length - 1;
  if (constructors !== expected.constructors || canParse !== expected.canParse) {
    throw new Error(
      `Unexpected TypeBox URL usage in ${path}: ${constructors} constructors, ${canParse} canParse calls.`
    );
  }
  // Bind the Web API lexically, leaving TypeBox's own reference resolution intact.
  return `${TYPEBOX_URL_IMPORT}\n${source}`;
}

/**
 * Installs the Web `TextEncoder` surface before a Civ7 map bundle evaluates.
 * Civ7's embedded V8 omits that API, while TypeBox constructs an encoder during
 * module initialization, so this code must remain an esbuild banner rather than
 * an imported polyfill.
 */
export const civ7MapScriptTextEncoderBanner = `
/* Swooper map-script TextEncoder compatibility */
if (typeof globalThis.TextEncoder === "undefined") {
  globalThis.TextEncoder = class TextEncoder {
    constructor() {
      this.encoding = "utf-8";
    }
    encode(input = "") {
      const bytes = [];
      const value = String(input);
      for (let i = 0; i < value.length; i++) {
        let codePoint = value.codePointAt(i);
        if (codePoint === undefined) continue;
        if (codePoint >= 0xd800 && codePoint <= 0xdfff) codePoint = 0xfffd;
        if (codePoint > 0xffff) i++;
        if (codePoint <= 0x7f) {
          bytes.push(codePoint);
        } else if (codePoint <= 0x7ff) {
          bytes.push(0xc0 | (codePoint >> 6), 0x80 | (codePoint & 0x3f));
        } else if (codePoint <= 0xffff) {
          bytes.push(0xe0 | (codePoint >> 12), 0x80 | ((codePoint >> 6) & 0x3f), 0x80 | (codePoint & 0x3f));
        } else {
          bytes.push(0xf0 | (codePoint >> 18), 0x80 | ((codePoint >> 12) & 0x3f), 0x80 | ((codePoint >> 6) & 0x3f), 0x80 | (codePoint & 0x3f));
        }
      }
      return new Uint8Array(bytes);
    }
    encodeInto(source, destination) {
      const value = String(source);
      let read = 0;
      let written = 0;
      while (read < value.length) {
        const codePoint = value.codePointAt(read);
        const codeUnitLength = codePoint !== undefined && codePoint > 0xffff ? 2 : 1;
        const encoded = this.encode(value.slice(read, read + codeUnitLength));
        if (written + encoded.length > destination.length) break;
        for (let i = 0; i < encoded.length; i++) destination[written + i] = encoded[i];
        read += codeUnitLength;
        written += encoded.length;
      }
      return { read, written };
    }
  };
}
`;

/**
 * Adapts TypeBox's final bundled modules to the syntax supported by Civ7's V8.
 * The format registry intentionally starts empty because no admitted MapGen
 * schema uses formats. URL resolution remains private to TypeBox and falls back
 * to an RFC 3986/3987 implementation when the host omits the Web URL API. Each
 * source edit is surgical and fails closed when a TypeBox upgrade changes the
 * upstream declarations we own replacing.
 */
export const civ7TypeBoxCompatibilityPlugin: Plugin = {
  name: "civ7-typebox-compatibility",
  setup(build) {
    build.onResolve({ filter: /^civ7:typebox-url$/ }, () => ({
      path: "url",
      namespace: TYPEBOX_URL_NAMESPACE,
    }));
    build.onLoad({ filter: /.*/, namespace: TYPEBOX_URL_NAMESPACE }, () => ({
      contents: TYPEBOX_URL_MODULE,
      loader: "js",
    }));
    build.onResolve({ filter: /^uri-js$/, namespace: TYPEBOX_URL_NAMESPACE }, () => ({
      path: TYPEBOX_URI_JS_PATH,
    }));
    build.onResolve({ filter: /^typebox\/format$/ }, () => ({
      path: "format",
      namespace: TYPEBOX_FORMAT_NAMESPACE,
    }));
    build.onResolve({ filter: /format[/\\]index\.mjs$/ }, (args) => {
      if (!args.importer.includes("/typebox/") && !args.importer.includes("\\typebox\\")) {
        return undefined;
      }
      return { path: "format", namespace: TYPEBOX_FORMAT_NAMESPACE };
    });
    build.onLoad({ filter: /.*/, namespace: TYPEBOX_FORMAT_NAMESPACE }, () => ({
      contents: TYPEBOX_FORMAT_MODULE,
      loader: "js",
    }));
    build.onLoad({ filter: /[/\\]typebox[/\\]build[/\\]guard[/\\]emit\.mjs$/ }, async (args) => {
      const source = await readFile(args.path, "utf8");
      const occurrences = source.split(TYPEBOX_UNICODE_IDENTIFIER_DECLARATION).length - 1;
      if (occurrences !== 1) {
        throw new Error(
          `TypeBox guard emitter compatibility expected one Unicode identifier declaration; found ${occurrences}.`
        );
      }
      return {
        contents: source.replace(
          TYPEBOX_UNICODE_IDENTIFIER_DECLARATION,
          CIV7_ASCII_IDENTIFIER_DECLARATION
        ),
        loader: "js",
      };
    });
    build.onLoad(
      {
        filter:
          /[/\\]typebox[/\\]build[/\\]schema[/\\](?:engine[/\\]_stack|resolve[/\\]resolve)\.mjs$/,
      },
      async (args) => ({
        contents: adaptTypeBoxURLSource(args.path, await readFile(args.path, "utf8")),
        loader: "js",
      })
    );
  },
};

/** Shared settings for Civ VII map scripts and isolated diagnostic probes. */
export function mapProgramOptions(root: string) {
  return {
    bundle: true,
    write: false,
    format: "esm",
    target: "esnext",
    platform: "neutral",
    banner: { js: civ7MapScriptTextEncoderBanner },
    external: ["/base-standard/*"],
    absWorkingDir: root,
    nodePaths: [resolve(root, "node_modules")],
    plugins: [civ7TypeBoxCompatibilityPlugin],
    tsconfigRaw: {},
  } satisfies BuildOptions;
}

/** Compile one native entry in memory. Only known, static game modules may remain external. */
export async function buildMapProgram({
  root,
  entryPoint,
  plugins = [],
  minify = false,
}: {
  root: string;
  entryPoint: string;
  plugins?: readonly Plugin[];
  minify?: boolean;
}) {
  const options = mapProgramOptions(root);
  const result = await build({
    ...options,
    entryPoints: [entryPoint],
    plugins: [...options.plugins, ...plugins],
    metafile: true,
    minify,
    charset: "ascii",
  });
  const [program] = result.outputFiles;
  const [module] = Object.values(result.metafile.outputs);
  if (
    !program?.contents.length ||
    result.outputFiles.length !== 1 ||
    !module?.imports.length ||
    program.text.includes(root)
  ) {
    throw new Error("Expected one self-contained map script with Civ VII imports.");
  }
  // Check contributing source paths before minification can hide a host-only dependency.
  for (const [path, input] of Object.entries(module.inputs)) {
    if (!input.bytesInOutput) continue;
    const source = path.replaceAll("\\", "/");
    if (
      /(?:^|\/)(?:mapgen-cartography|mapgen-studio|react|react-dom|@deck\.gl|plugins\/web)\//.test(
        source
      ) ||
      /(?:^|\/)(?:editor|forecast|inspection|preview|study)\.[cm]?[jt]s$/.test(source) ||
      /\.[jt]sx$/.test(source)
    ) {
      throw new Error(`Host-only code in native map program: ${path}`);
    }
  }
  for (const { kind, path } of module.imports) {
    if (
      kind !== "import-statement" ||
      !path.startsWith("/base-standard/") ||
      !Object.hasOwn(resolution.compilerOptions.paths, path)
    ) {
      throw new Error(`Unexpected game import: ${path}`);
    }
  }
  return { text: program.text, contents: program.contents, inputs: module.inputs };
}
