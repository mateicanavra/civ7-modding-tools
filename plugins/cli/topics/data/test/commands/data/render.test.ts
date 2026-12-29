import { beforeEach, describe, expect, test, vi } from "vitest";
import { run } from "../../run";

vi.mock("@civ7/xml-graph", () => ({
  renderSvg: vi.fn(async () => "<svg />"),
}));

vi.mock("../../../src/resource-paths", () => ({
  loadResourcePaths: vi.fn(async () => ({ graph: (seed: string) => "/configured/" + seed })),
}));

vi.mock("node:fs", () => ({
  existsSync: vi.fn(() => true),
  promises: {
    readFile: vi.fn(async () => "digraph {}"),
    mkdir: vi.fn(async () => {}),
    writeFile: vi.fn(async () => {}),
  },
}));

import { promises as fs } from "node:fs";
import { renderSvg } from "@civ7/xml-graph";
import Render from "../../../src/commands/data/render";
import { loadResourcePaths } from "../../../src/resource-paths";

describe("render command", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("renders an explicit DOT path without consulting the profile", async () => {
    await run(Render, ["input.dot", "out.svg"]);
    expect(renderSvg).toHaveBeenCalledWith("digraph {}", "dot");
    expect(loadResourcePaths).not.toHaveBeenCalled();
  });

  test("reads and renders the graph for the configured profile", async () => {
    await run(Render, ["LEADER_TEST", "--profile", "fixture", "--config", "config.jsonc"]);
    expect(loadResourcePaths).toHaveBeenCalledWith(
      expect.objectContaining({ profile: "fixture", config: "config.jsonc" })
    );
    expect(fs.readFile).toHaveBeenCalledWith("/configured/LEADER_TEST/graph.dot", "utf8");
    expect(fs.writeFile).toHaveBeenCalledWith(
      "/configured/LEADER_TEST/graph.svg",
      "<svg />",
      "utf8"
    );
  });
});
