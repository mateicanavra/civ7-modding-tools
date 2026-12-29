import { indexModPaths } from "./paths";
import { attribute, declaration, escapeXml } from "./text";

// These action elements all accept ordered Item paths. The loader also has other action shapes.
const itemActions = ["UpdateDatabase", "UpdateText", "ImportFiles", "UIScripts"] as const;
type ItemAction = {
  readonly kind: (typeof itemActions)[number];
  readonly items: readonly string[];
};

export interface ModInfo {
  readonly id: string;
  readonly version: number;
  readonly properties: {
    readonly name?: string;
    readonly description?: string;
    readonly authors?: string;
    readonly package?: string;
    readonly affectsSavedGames?: boolean;
  };
  readonly dependencies?: readonly { readonly id: string; readonly title: string }[];
  readonly criteria: readonly {
    readonly id: string;
    readonly condition: "always" | { readonly ageInUse: string };
  }[];
  readonly groups: readonly {
    readonly id: string;
    readonly scope: "game" | "shell";
    readonly criteria: string;
    readonly actions: readonly ItemAction[];
  }[];
  readonly localizedText?: readonly string[];
}

function uniqueIds(label: string, rows: readonly { readonly id: string }[]) {
  const ids = new Set<string>();
  for (const { id } of rows) {
    if (!id.trim() || ids.has(id)) throw new Error(`Missing or duplicate ${label} id: ${id}`);
    ids.add(id);
  }
  return ids;
}

/** Render only the selected actions. A payload may intentionally serve more than one scope. */
export function renderModInfo(info: ModInfo, payloadPaths: readonly string[]): string {
  const files = indexModPaths(payloadPaths);
  const criteria = uniqueIds("criterion", info.criteria);
  uniqueIds("action group", info.groups);
  if (!info.id.trim() || !Number.isSafeInteger(info.version) || info.version < 0)
    throw new Error("Invalid mod identity or version.");

  function reference(path: string) {
    if (!files.has(path)) throw new Error(`Missing mod payload: ${path}`);
    return escapeXml(path);
  }

  const props = info.properties;
  const lines = [
    declaration,
    `<Mod id="${attribute(info.id)}" version="${info.version}" xmlns="ModInfo">`,
    "\t<Properties>",
  ];
  for (const [key, value] of Object.entries({
    Name: props.name,
    Description: props.description,
    Authors: props.authors,
    Package: props.package,
    AffectsSavedGames:
      props.affectsSavedGames === undefined ? undefined : String(Number(props.affectsSavedGames)),
  })) {
    if (value !== undefined) lines.push(`\t\t<${key}>${escapeXml(value)}</${key}>`);
  }
  lines.push("\t</Properties>");
  if (info.dependencies?.length) {
    lines.push("\t<Dependencies>");
    for (const { id, title } of info.dependencies) {
      if (!id.trim() || !title.trim()) throw new Error("Missing dependency id or title.");
      if (id === info.id) throw new Error(`Mod cannot be its own dependency: ${id}`);
      lines.push(`\t\t<Mod id="${attribute(id)}" title="${attribute(title)}"/>`);
    }
    lines.push("\t</Dependencies>");
  }
  if (info.criteria.length) {
    lines.push("\t<ActionCriteria>");
    for (const { id, condition } of info.criteria) {
      lines.push(`\t\t<Criteria id="${attribute(id)}">`);
      if (condition === "always") lines.push("\t\t\t<AlwaysMet></AlwaysMet>");
      else {
        if (!condition.ageInUse.trim()) throw new Error("Missing age condition.");
        lines.push(`\t\t\t<AgeInUse>${escapeXml(condition.ageInUse)}</AgeInUse>`);
      }
      lines.push("\t\t</Criteria>");
    }
    lines.push("\t</ActionCriteria>");
  }
  if (info.groups.length) {
    lines.push("\t<ActionGroups>");
    for (const group of info.groups) {
      if (!criteria.has(group.criteria)) throw new Error(`Unknown criterion: ${group.criteria}`);
      if (group.scope !== "game" && group.scope !== "shell")
        throw new Error("Unknown mod action scope.");
      lines.push(
        `\t\t<ActionGroup id="${attribute(group.id)}" scope="${group.scope}" criteria="${attribute(group.criteria)}">`,
        "\t\t\t<Actions>"
      );
      for (const { kind, items } of group.actions) {
        if (!itemActions.includes(kind)) throw new Error(`Unsupported item action: ${kind}`);
        lines.push(`\t\t\t\t<${kind}>`);
        for (const path of items) lines.push(`\t\t\t\t\t<Item>${reference(path)}</Item>`);
        lines.push(`\t\t\t\t</${kind}>`);
      }
      lines.push("\t\t\t</Actions>", "\t\t</ActionGroup>");
    }
    lines.push("\t</ActionGroups>");
  }
  if (info.localizedText?.length) {
    lines.push("\t<LocalizedText>");
    for (const path of info.localizedText) lines.push(`\t\t<File>${reference(path)}</File>`);
    lines.push("\t</LocalizedText>");
  }
  return [...lines, "</Mod>", ""].join("\n");
}
