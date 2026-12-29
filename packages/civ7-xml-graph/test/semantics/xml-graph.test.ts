import { describe, expect, it } from "vitest";
import { crawlGraph, exploreGraph, graphToDot, graphToJson, type XmlSource } from "../../src";

const base = {
  file: "z-base",
  text: `<Database>
    <Leaders><Row LeaderType="LEADER_TEST" TraitType="TRAIT_TEST" /></Leaders>
    <Traits><Row TraitType="TRAIT_TEST" ModifierId="MOD_OLD" /></Traits>
  </Database>`,
};
const replacement = {
  file: "a-replacement",
  text: '<Database><Traits><Row TraitType="TRAIT_TEST" ModifierId="MOD_NEW" /></Traits></Database>',
};
const remove = {
  file: "b-removal",
  text: '<Database><Traits><Delete TraitType="TRAIT_TEST" /></Traits></Database>',
};
const seed = "LEADER_TEST";

describe("XML graph", () => {
  it("uses supplied layer order, not the alphabetic order of the source labels", async () => {
    const result = await crawlGraph([base, replacement], seed);
    const { nodes, edges } = graphToJson(result.graph);
    expect(nodes.map((n) => n.id)).toEqual(["LEADER_TEST", "TRAIT_TEST"]);
    expect(nodes[1].row.ModifierId).toBe("MOD_NEW");
    expect(nodes[1].file).toBe(replacement.file);
    expect(edges).toEqual([
      { from: "Leaders:LEADER_TEST", to: "Traits:TRAIT_TEST", label: "TraitType" },
    ]);
    expect(result.manifestFiles).toEqual([replacement.file, base.file]);
    const reversed = await crawlGraph([replacement, base], seed);
    expect(graphToJson(reversed.graph).nodes[1].row.ModifierId).toBe("MOD_OLD");
    expect(reversed.manifestFiles).toEqual([base.file]);
  });

  it("removes a deleted target and its edge, then restores only the later row", async () => {
    const deleted = await crawlGraph([base, remove], seed);
    expect(deleted.graph.nodes.size).toBe(1);
    expect(deleted.graph.edges).toEqual([]);
    expect(deleted.manifestFiles).toEqual([base.file]);
    const restored = await crawlGraph([base, remove, replacement], seed);
    expect(graphToJson(restored.graph)).toEqual(
      graphToJson((await crawlGraph([base, replacement], seed)).graph)
    );
    expect(restored.manifestFiles).toEqual([replacement.file, base.file]);
  });

  it("renders the supplied provenance without treating identifiers as local paths", async () => {
    const result = await exploreGraph({
      sources: [{ ...base, file: "/opaque/base.xml" }],
      seed,
      emitHtml: true,
      describeSource: () => ({ label: "Original XML", url: "file:///layer%201.xml" }),
    });
    expect(result.dot).toContain('URL="file:///layer%201.xml"');
    expect(result.dot).toContain("Original XML");
    expect(result.svg).toContain("<svg");
    expect(result.svg).toContain("file:///layer%201.xml");
    expect(result.html).toContain("<svg");
    expect(result.manifestFiles).toEqual(["/opaque/base.xml"]);
    const plain = graphToDot(result.graph);
    expect(plain).not.toContain("file://");
    expect(plain).toContain("/opaque/base.xml");
  });

  it("links requirement clusters to their source as well as ordinary rows", async () => {
    const source = {
      file: "layer #1.xml",
      text: '<Database><RequirementSets><Row RequirementSetId="RS_TEST" RequirementSetType="TEST_ALL" /></RequirementSets></Database>',
    };
    const { graph } = await crawlGraph([source], "RequirementSets:RS_TEST");
    const dot = graphToDot(graph, (file) => ({ label: file, url: "file:///layer%20%231.xml" }));
    expect(dot).toContain("cluster_reqset_RS_TEST");
    expect(dot).toContain("layer #1.xml");
    expect(dot).toContain('URL="file:///layer%20%231.xml"');
  });

  it("skips layout rows without losing data from adjacent rows or layers", async () => {
    const layout = { file: "layout", text: "<Layout><Row/><Row>123</Row></Layout>" };
    const mixed = {
      file: "mixed",
      text: '<Database><Traits><Row/><Row TraitType="TRAIT_TEST" ModifierId="NEW" /></Traits></Database>',
    };
    const result = await crawlGraph([base, layout, mixed], seed);
    expect(result.graph.nodes.size).toBe(2);
    expect(result.graph.edges).toHaveLength(1);
    expect(result.manifestFiles).toEqual(["mixed", base.file]);
  });

  it("rejects a partial stream and preserves the caller's error", async () => {
    const failure = new Error("Unreadable patch");
    async function* sources(): AsyncGenerator<XmlSource> {
      yield base;
      throw failure;
    }
    await expect(crawlGraph(sources(), seed)).rejects.toMatchObject({ cause: failure });
    expect(failure.message).toBe("Unreadable patch");
  });

  it("reports invalid seeds without consuming the source", async () => {
    const logs: string[] = [];
    async function* sources(): AsyncGenerator<XmlSource> {
      throw new Error("should not read");
    }
    await expect(
      crawlGraph(sources(), "BAD_SEED", (message) => logs.push(message))
    ).rejects.toThrow(/crawlGraph failed: Could not parse seed/);
    expect(logs.at(-1)).toContain("BAD_SEED");
  });

  it("reports the failing stage of an exploration", async () => {
    const logs: string[] = [];
    await expect(
      exploreGraph({ sources: [base], seed: "BAD", log: (message) => logs.push(message) })
    ).rejects.toThrow(/exploreGraph failed: crawlGraph failed: Could not parse seed/);
    expect(logs.at(-1)).toContain("exploreGraph failed");
  });
});
