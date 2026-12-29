import { ux } from "@oclif/core";
import { expect, test, vi } from "vitest";
import topics from "../../../../src/commands/game/play/topics";
import { run } from "../../../run";

async function output(...args: string[]) {
  const writes = vi.spyOn(ux, "stdout").mockImplementation(() => {});
  try {
    await run(topics, args);
    return writes.mock.calls.map(([line]) => String(line)).join("\n");
  } finally {
    writes.mockRestore();
  }
}

test("both formats distinguish historical references from current commands", async () => {
  const all = JSON.parse(await output("--json"));
  const text = await output();
  expect(all.availableFamilies).toHaveLength(13);
  expect(all.topics).toHaveLength(all.availableFamilies.length);
  expect(new Set(all.topics.flatMap((topic: { commands: string[] }) => topic.commands))).toEqual(
    new Set([
      "game autoplay",
      "game watch",
      "game play rehydrate",
      "game local-data inspect",
      "game play end-turn",
      "game play topics --family surface-design",
      "game play priorities",
      "game play notifications list",
      "game play unit ready",
      "game play unit move-preview",
      "game play ready-city",
    ])
  );
  for (const topic of all.topics) {
    expect(topic.references).not.toHaveLength(0);
    expect(topic.references.join(" ")).not.toMatch(
      /early-game-decision-context|current-online-play-context|unit-move-preview\.md/
    );
    expect(topic.proof).toMatch(/historical/i);
    expect(text).toContain(topic.proof);
    expect(text).toContain(topic.boundary);
  }
  expect(text).not.toMatch(/live-proved|add wrappers|use a named action command/i);
});

test("a caller reconnecting after a possible send gets the limit on the filtered row", async () => {
  const [blockers] = JSON.parse(await output("-f", "end-turn", "--json")).topics;
  expect(blockers.family).toBe("blockers");
  expect(blockers.commands).toContain("game play end-turn");
  expect(blockers.references).toContain("docs/system/cli/OPERATIONS.md#game-commands");
  expect(blockers.proof).toMatch(/historical.*boot.*cannot confirm.*retry/i);
  expect(blockers.boundary).toMatch(/readiness only.*--send is refused.*no force/i);
  const text = await output("--family", "end-turn");
  expect(text).toContain(blockers.proof);
  expect(text).toContain(blockers.boundary);
  const restart = await output("-f", "rehydrate");
  expect(restart).toMatch(/cannot confirm a prior action/);
  expect(restart).toMatch(/cannot restart.*repeating an uncertain action/);
});

test.each(["tech", "siege"])(
  "the %s alias filters references without suggesting an action",
  async (alias) => {
    const { topics: rows } = JSON.parse(await output("-f", alias, "--json"));
    expect(rows).toHaveLength(1);
    expect(rows[0].commands).toEqual([]);
    expect(rows[0].references.length).toBeGreaterThan(0);
    expect(rows[0].boundary).toMatch(/No CLI command/);
    const text = await output("-f", alias);
    expect(text).toContain("commands: none");
    expect(text).toContain(rows[0].boundary);
  }
);

test("the preview shortcut explains the inputs and limits of a visible path", async () => {
  const [unit] = JSON.parse(await output("-f", "units", "--json")).topics;
  expect(unit.commands).toContain("game play unit move-preview");
  expect(unit.proof).toContain("every plot to be visible now");
  expect(unit.boundary).toMatch(/view\.unitId.*--unit-id.*--destination.*owner, id or type/);
  expect(unit.boundary).toMatch(/cannot move.*legality.*arrival time/);
});

test.each([
  ["ai-mod", "rhq-ai"],
  ["pubsub", "evented-stream"],
  ["blockers", "blockers"],
  ["  UNIT  ", "unit"],
  ["diplomacy", "diplomacy"],
  ["front", "front"],
  ["tactics", "tactics"],
])("resolves topic family %s without a live client", async (query, family) => {
  expect(JSON.parse(await output("-f", query, "--json"))).toMatchObject({
    ok: true,
    topics: [{ family }],
  });
});
test("rejects unknown topic families", async () => {
  await expect(run(topics, ["--family", "not-a-family"])).rejects.toThrow(
    /Unknown live-play topic family/
  );
});
