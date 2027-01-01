import { readFile } from "node:fs/promises";
import { join, posix } from "node:path";
import ts from "typescript";
import {
  type ModuleCatalog,
  parseDiagnostics,
  resolveRetainedModuleSpecifier,
} from "./module-catalog.js";
import type { RealmClosure } from "./realms.js";
import { compareUtf8, type EmbeddedTypeScriptSource } from "./source-maps.js";

type Modules = Pick<ModuleCatalog, "compiledModuleIds" | "declarationModuleIds">;
type RealmEvidence = {
  readonly moduleIds: RealmClosure["moduleIds"];
  readonly roots: readonly { readonly virtualId: string }[];
};

// These are syntactic families for discovery, never a list of permitted operations.
function inProfile(receiver: string, member: string): boolean {
  switch (receiver) {
    case "engine":
      return member === "call";
    case "UI":
      return /^(can[A-Z]|isIn[A-Z]|notifyUIReady)/.test(member);
    case "Network":
      return /^can[A-Z]|Game$|AgeTransition$/.test(member);
    case "GameSetup":
      return /Parameter|CreateGameSettings/.test(member);
    case "GameStateStorage":
      return true;
    default:
      return false;
  }
}

interface Site {
  readonly receiver: string;
  readonly member: string;
  readonly selector?: string | null;
  readonly selectorSyntax?: string | null;
  readonly argumentCount: number | null;
  readonly operandCount: number | null;
  readonly operandSyntax: readonly string[];
  readonly resultUse: "discarded" | "returned" | "awaited" | "expression";
  readonly line: number;
  readonly column: number;
}

// Bind one file at a time, without host declarations, sibling globals or
// import resolution. A parameter named UI must not count as native.
function bind(file: ts.SourceFile) {
  const options: ts.CompilerOptions = {
    allowJs: true,
    noLib: true,
    noResolve: true,
    types: [],
    moduleDetection: ts.ModuleDetectionKind.Force,
    target: ts.ScriptTarget.ESNext,
  };
  const program = ts.createProgram([file.fileName], options, {
    ...ts.createCompilerHost(options),
    getSourceFile: (path) => (path === file.fileName ? file : undefined),
    fileExists: (path) => path === file.fileName,
    readFile: (path) => (path === file.fileName ? file.text : undefined),
  });
  return program.getTypeChecker();
}

function resultUse(node: ts.CallExpression): Site["resultUse"] {
  const parent = node.parent;
  if (ts.isExpressionStatement(parent) || ts.isVoidExpression(parent)) return "discarded";
  if (ts.isReturnStatement(parent) || ts.isArrowFunction(parent)) return "returned";
  if (ts.isAwaitExpression(parent)) return "awaited";
  return "expression";
}

function syntax(node: ts.Expression) {
  // NumericLiteral has an enum alias, FirstLiteralToken, in TypeScript 6.
  return ts.isNumericLiteral(node) ? "NumericLiteral" : ts.SyntaxKind[node.kind];
}

function scan(file: ts.SourceFile): Site[] {
  let checker: ts.TypeChecker | undefined;
  const sites: Site[] = [];
  function visit(node: ts.Node) {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const { expression: receiver, name } = node.expression;
      if (
        ts.isIdentifier(receiver) &&
        inProfile(receiver.text, name.text) &&
        !(checker ??= bind(file)).getSymbolAtLocation(receiver)
      ) {
        const engine = receiver.text === "engine";
        const first = node.arguments[0];
        const selector = first && ts.isStringLiteralLike(first) ? first.text : null;
        const argumentCount = node.arguments.some(ts.isSpreadElement)
          ? null
          : node.arguments.length;
        const operandCount =
          argumentCount === null || (engine && !first) ? null : argumentCount - Number(engine);
        const { line, character } = file.getLineAndCharacterOfPosition(receiver.getStart(file));
        sites.push({
          receiver: receiver.text,
          member: name.text,
          ...(engine ? { selector, selectorSyntax: first ? syntax(first) : null } : {}),
          argumentCount,
          operandCount,
          operandSyntax: node.arguments.slice(engine ? 1 : 0).map(syntax),
          resultUse: resultUse(node),
          line: line + 1,
          column: character + 1,
        });
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  return sites;
}

// A body-only import can disappear from a declaration. Track static shipped edges
// separately, without assigning a realm from the path or from an observed call.
function imports(file: ts.SourceFile, id: string, catalog: Modules): string[] {
  const targets: string[] = [];
  for (const statement of file.statements) {
    if (!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) continue;
    const specifier = statement.moduleSpecifier;
    if (!specifier || !ts.isStringLiteral(specifier)) continue;
    const extension = posix.extname(specifier.text);
    if (extension && extension !== ".js" && extension !== ".jsx") continue;
    const edge = resolveRetainedModuleSpecifier(catalog, id, specifier.text);
    if (edge.status === "compiled-only" || edge.status === "declaration") {
      targets.push(edge.targetVirtualId);
    }
  }
  return targets;
}

function reach(roots: readonly string[], graph: ReadonlyMap<string, readonly string[]>) {
  const visited = new Set(roots);
  for (const id of visited) {
    for (const target of graph.get(id) ?? []) visited.add(target);
  }
  return visited;
}

function membership(shell: boolean, game: boolean) {
  return shell ? (game ? "both" : "shell") : game ? "game" : "neither";
}

function parseFile(path: string, text: string) {
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.ESNext, true);
  const error = parseDiagnostics(file)[0];
  if (error) throw Error(`Invalid App UI source: ${path} TS${error.code}`);
  return file;
}

/** Project observed syntax only. No shipped module is executed or resolved through the host. */
export async function projectNativeCalls(
  snapshotRoot: string,
  catalog: Modules & {
    readonly sourceMaps: {
      readonly embeddedTypeScriptSources: readonly EmbeddedTypeScriptSource[];
    };
  },
  realms: Readonly<Record<"shell" | "game", RealmEvidence>>
) {
  const ids = catalog.compiledModuleIds.filter((id) => /^\/[^/]+\/ui(?:-next)?\//.test(id));
  const sources = new Map(
    catalog.sourceMaps.embeddedTypeScriptSources.map((source) => [source.compiledPath, source])
  );
  let embeddedFiles = 0;
  const graph = new Map<string, string[]>();
  const observed = [];
  for (const id of ids) {
    const path = "Base/modules" + id;
    const file = parseFile(path, await readFile(join(snapshotRoot, path), "utf8"));
    graph.set(id, imports(file, id, catalog));
    const source = sources.get(path);
    const shipped = scan(file);
    if (source) embeddedFiles++;
    const embedded = source ? scan(parseFile(source.sourcePath, source.sourceText)) : [];
    if (shipped.length || embedded.length) {
      observed.push({ id, source: source?.sourcePath ?? null, shipped, embedded });
    }
  }
  const fromRoots = (realm: "shell" | "game") =>
    reach(
      realms[realm].roots.map((root) => root.virtualId),
      graph
    );
  const shell = fromRoots("shell");
  const game = fromRoots("game");
  return {
    schemaVersion: 1,
    shippedFiles: ids.length,
    embeddedFiles,
    modules: observed
      .sort((a, b) => compareUtf8(a.id, b.id))
      .map(({ id, ...data }) => ({
        id,
        staticImports: membership(shell.has(id), game.has(id)),
        declarations: membership(
          realms.shell.moduleIds.includes(id),
          realms.game.moduleIds.includes(id)
        ),
        ...data,
      })),
  };
}
