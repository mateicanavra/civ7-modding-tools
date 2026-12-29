import { SaxesParser } from "saxes";
import { describe, expect, test } from "vitest";
import { type ModInfo, renderEnglishText, renderModInfo } from "../../src";

const text = "text/en_us/Unlock & Lore.xml";
const icon = "icons/portrait.png";
const db = "data/unlock.xml";
const payloads = [icon, db, text];
const title = `A "leader" & a 'map' <name> &lt; &#34; `;
const release = {
  id: "example-civ",
  version: 2,
  properties: { name: title, affectsSavedGames: false },
  criteria: [{ id: "ancient", condition: { ageInUse: "AGE_ANTIQUITY" } }],
  groups: [
    {
      id: "client",
      scope: "shell",
      criteria: "ancient",
      actions: [
        { kind: "ImportFiles", items: [icon] },
        { kind: "UpdateText", items: [text] },
      ],
    },
    {
      id: "rules",
      scope: "game",
      criteria: "ancient",
      actions: [
        { kind: "UpdateDatabase", items: [db] },
        { kind: "UpdateText", items: [text] },
      ],
    },
  ],
} as const satisfies ModInfo;

function read(xml: string) {
  const parser = new SaxesParser();
  const tags: string[] = [];
  const values: [string, string][] = [];
  const groups: Record<string, string>[] = [];
  const dependencies: Record<string, string>[] = [];
  parser.on("opentag", (tag) => {
    if (tags.at(-1) === "Dependencies" && tag.name === "Mod") dependencies.push(tag.attributes);
    tags.push(tag.name);
    if (tag.name === "ActionGroup") groups.push(tag.attributes);
  });
  parser.on("text", (value) => {
    if (value.trim()) values.push([tags.join("/"), value]);
  });
  parser.on("closetag", () => {
    tags.pop();
  });
  parser.write(xml).close();
  return { groups, values, dependencies };
}

describe("Civ mod format", () => {
  test("loads ordered references across scopes without inventing a map or dependency", () => {
    const xml = renderModInfo(release, payloads);
    const { groups, values } = read(xml);
    expect(groups).toEqual([
      { id: "client", scope: "shell", criteria: "ancient" },
      { id: "rules", scope: "game", criteria: "ancient" },
    ]);
    expect(values).toEqual([
      ["Mod/Properties/Name", title],
      ["Mod/Properties/AffectsSavedGames", "0"],
      ["Mod/ActionCriteria/Criteria/AgeInUse", "AGE_ANTIQUITY"],
      ["Mod/ActionGroups/ActionGroup/Actions/ImportFiles/Item", icon],
      ["Mod/ActionGroups/ActionGroup/Actions/UpdateText/Item", text],
      ["Mod/ActionGroups/ActionGroup/Actions/UpdateDatabase/Item", db],
      ["Mod/ActionGroups/ActionGroup/Actions/UpdateText/Item", text],
    ]);
    expect(xml).not.toContain("<Dependencies>");
    expect(xml).toBe(renderModInfo(release, [...payloads].reverse()));
  });

  test("preserves declared dependency and item order regardless of payload order", () => {
    const additional = "data/abilities.xml";
    const dependencies = [
      { id: "world", title: "World & Terrain" },
      { id: "base", title: "Base" },
    ];
    const manifest: ModInfo = {
      ...release,
      dependencies,
      groups: [
        { ...release.groups[1], actions: [{ kind: "UpdateDatabase", items: [db, additional] }] },
      ],
    };
    const xml = renderModInfo(manifest, [additional, db]);
    expect(renderModInfo(manifest, [db, additional])).toBe(xml);
    const parsed = read(xml);
    expect(parsed.dependencies).toEqual([
      { id: "world", title: "World & Terrain" },
      { id: "base", title: "Base" },
    ]);
    expect(parsed.values.filter(([path]) => path.endsWith("/UpdateDatabase/Item"))).toEqual([
      ["Mod/ActionGroups/ActionGroup/Actions/UpdateDatabase/Item", db],
      ["Mod/ActionGroups/ActionGroup/Actions/UpdateDatabase/Item", additional],
    ]);
  });

  test("rejects unnamed dependencies and a mod that depends on itself", () => {
    for (const dependency of [
      { id: " ", title: "Empty" },
      { id: "base", title: " " },
      { id: release.id, title },
    ]) {
      expect(() => renderModInfo({ ...release, dependencies: [dependency] }, payloads)).toThrow(
        /dependency/i
      );
    }
  });

  test("requires all selected payloads but permits a file to serve multiple actions", () => {
    for (const path of payloads) {
      expect(() =>
        renderModInfo(
          release,
          payloads.filter((file) => file !== path)
        )
      ).toThrow(path);
    }
    expect(() => renderModInfo({ ...release, localizedText: ["module.xml"] }, payloads)).toThrow(
      "module.xml"
    );
    expect(() => renderModInfo(release, [...payloads, icon])).toThrow(/Duplicate/);
    expect(() => renderModInfo(release, [...payloads, "../foreign"])).toThrow(/relative/);
  });

  test("rejects duplicate group and criterion IDs, and dangling criteria", () => {
    expect(() =>
      renderModInfo({ ...release, groups: [...release.groups, release.groups[0]] }, payloads)
    ).toThrow(/duplicate action group/);
    expect(() =>
      renderModInfo({ ...release, criteria: [...release.criteria, ...release.criteria] }, payloads)
    ).toThrow(/duplicate criterion/);
    expect(() => renderModInfo({ ...release, criteria: [] }, payloads)).toThrow(
      /Unknown criterion/
    );
  });

  test("keeps UI startup separate from a file import", () => {
    const script = "ui/entry.js";
    const groups = [
      { ...release.groups[0], actions: [{ kind: "UIScripts", items: [script] }] },
    ] as const;
    const { values } = read(renderModInfo({ ...release, groups }, [script]));
    expect(values.at(-1)).toEqual(["Mod/ActionGroups/ActionGroup/Actions/UIScripts/Item", script]);
  });

  test("round-trips literal text, not markup or pre-escaped entities", () => {
    const value = "<![CDATA[not markup]]>\n" + title + "\r\n";
    const tag = "LOC_TEST_&";
    const xml = renderEnglishText([{ tag, text: value }]);
    expect(read(xml).values).toEqual([["Database/EnglishText/Row/Text", value]]);
    expect(xml).toContain('Tag="LOC_TEST_&amp;"');
    expect(() =>
      renderEnglishText([
        { tag, text: value },
        { tag, text: value },
      ])
    ).toThrow(/duplicate/);
    for (const bad of ["\x00", "\uD800", "\ufffe"])
      expect(() => renderEnglishText([{ tag, text: bad }])).toThrow(/XML/);
  });
});
