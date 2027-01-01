import { indexModPaths, type ModInfo, renderEnglishText, renderModInfo } from "@civ7/mod-format";
import { assertMapProduct, type MapProduct } from "./product.js";

type Payload = Readonly<{ relativePath: string; content: string }>;
export type MapRegistrationInput = Readonly<{
  product: MapProduct;
  program: string;
  scriptPath?: string;
  tag?: string;
  label?: Pick<MapProduct, "name" | "description" | "sortIndex">;
  disabledParameters?: readonly string[];
}>;
export type MapModInput = Readonly<{
  module: Pick<ModInfo, "id" | "version" | "properties" | "dependencies">;
  maps: readonly MapRegistrationInput[];
  /** Retain the installed XML bytes of an existing shell registration. */
  gameFirst?: boolean;
  criteriaId?: string;
  configPath?: string;
  textPath?: string;
  moduleText?: Payload;
  gameData?: readonly Payload[];
  extraText?: readonly { tag: string; text: string }[];
  exclusiveSets?: readonly { relativeDir: string; fileExtension: string }[];
}>;

/** The shell row, disabled parameters and game import share one exact module-relative script. */
export function buildMapModRegistration(
  input: Omit<MapModInput, "maps" | "exclusiveSets"> & {
    maps: readonly Omit<MapRegistrationInput, "program">[];
    uiScripts?: Readonly<Record<"shell" | "game", string>>;
  }
) {
  const {
    module,
    maps,
    configPath = "config.xml",
    textPath = "text.xml",
    moduleText,
    gameData = [],
  } = input;
  const { id: modId } = module;
  if (!maps.length || !/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(modId)) throw Error("Invalid map module");
  const ids = new Set<string>();
  const rows: string[] = [];
  const parameters: string[] = [];
  const text: { tag: string; text: string }[] = [];
  const registrations = maps.map(
    ({
      product,
      scriptPath = `maps/${product.id}.js`,
      tag = `LOC_MAP_${product.id.toUpperCase().replaceAll("-", "_")}`,
      label = product,
      disabledParameters = [],
    }) => {
      assertMapProduct(product);
      const { id } = product;
      const { name, description, sortIndex } = label;
      if (ids.has(id)) throw Error("Duplicate catalog map: " + id);
      ids.add(id);
      if (
        !name.trim() ||
        !description.trim() ||
        !Number.isSafeInteger(sortIndex) ||
        !/^LOC_[A-Z0-9_]+$/.test(tag) ||
        !/^maps\/[a-zA-Z0-9_-]+\.js$/.test(scriptPath)
      )
        throw Error("Invalid map registration for " + id);
      const mapScript = `{${modId}}/${scriptPath}`;
      rows.push(`\t\t<Row
\t\t\tFile="${mapScript}"
\t\t\tName="${tag}_NAME"
\t\t\tDescription="${tag}_DESCRIPTION"
\t\t\tSortIndex="${sortIndex}"
\t\t/>`);
      for (const parameter of disabledParameters) {
        if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(parameter)) throw Error("Invalid map parameter");
        parameters.push(
          `    <Row ParameterID="${parameter}" ConfigurationGroup="Map" ConfigurationKey="MapScript" Operator="NotEquals" ConfigurationValue="${mapScript}"/>`
        );
      }
      text.push(
        { tag: tag + "_NAME", text: name },
        { tag: tag + "_DESCRIPTION", text: description }
      );
      return { id, modId, scriptPath, mapScript };
    }
  );
  const config = [
    '<?xml version="1.0" encoding="utf-8"?>',
    "<Database>",
    "\t<Maps>",
    ...rows,
    "\t</Maps>",
    ...(parameters.length
      ? ["  <ParameterDependencies>", ...parameters, "  </ParameterDependencies>"]
      : []),
    "</Database>",
    "",
  ].join("\n");
  const before = [{ relativePath: configPath, content: config }];
  const after = [
    ...gameData,
    { relativePath: textPath, content: renderEnglishText([...text, ...(input.extraText ?? [])]) },
    ...(moduleText ? [moduleText] : []),
  ];
  const paths = [
    ...registrations.map((row) => row.scriptPath),
    ...Object.values(input.uiScripts ?? {}),
    ...[...before, ...after].map((file) => file.relativePath),
  ];
  const manifestPath = modId + ".modinfo";
  indexModPaths([...paths, manifestPath].map((path) => path.toLowerCase()));
  const updateText = { kind: "UpdateText", items: [textPath] } as const;
  const criteria = input.criteriaId ?? "always-" + modId;
  const scriptsFor = (realm: "shell" | "game") =>
    input.uiScripts ? [{ kind: "UIScripts" as const, items: [input.uiScripts[realm]] }] : [];
  const groups: ModInfo["groups"][number][] = [
    {
      id: "shell-" + modId,
      scope: "shell",
      criteria,
      actions: [
        { kind: "UpdateDatabase", items: [configPath] },
        updateText,
        ...scriptsFor("shell"),
      ],
    },
    {
      id: "game-" + modId,
      scope: "game",
      criteria,
      actions: [
        updateText,
        ...(gameData.length
          ? [{ kind: "UpdateDatabase" as const, items: gameData.map((file) => file.relativePath) }]
          : []),
        { kind: "ImportFiles", items: registrations.map((row) => row.scriptPath) },
        ...scriptsFor("game"),
      ],
    },
  ];
  const content = renderModInfo(
    {
      ...module,
      criteria: [{ id: criteria, condition: "always" }],
      groups: input.gameFirst ? groups.reverse() : groups,
      localizedText: moduleText ? [moduleText.relativePath] : [],
    },
    paths
  );
  return {
    registrations,
    files: [...before, { relativePath: manifestPath, content }, ...after],
  };
}

export function buildMapModFilePlan(input: MapModInput) {
  const { registrations, files } = buildMapModRegistration(input);
  const scripts: Payload[] = input.maps.map(({ program, product }, i) => {
    if (!program.trim()) throw Error("Invalid map registration for " + product.id);
    return { relativePath: registrations[i]!.scriptPath, content: program };
  });
  return {
    registrations,
    files: [...scripts, ...files],
    exclusiveSets: input.exclusiveSets ?? [{ relativeDir: "maps", fileExtension: ".js" }],
  };
}
