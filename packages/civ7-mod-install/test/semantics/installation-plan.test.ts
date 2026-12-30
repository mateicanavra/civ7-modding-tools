import { describe, expect, test } from "vitest";
import { planModInstallation } from "../../src";

const xml = { path: "xml/config.xml", sha256: "5".repeat(64) };
const art = { path: "Icons/Tile 01.dds", sha256: "a".repeat(64) };
const input = { modId: "maps_1-beta", files: [xml, art] };

describe("mod installation evidence", () => {
  test("retains the supplied identity and content, independent of list order or later edits", () => {
    const mutable = { ...xml };
    const plan = planModInstallation({ ...input, files: [mutable, art] });
    mutable.sha256 = art.sha256;
    expect(plan.matches([mutable, art])).toBe(false);
    expect(plan.matches([art, xml])).toBe(true);
    expect(plan.modId).toBe(input.modId);
    expect(() => plan.verifyStaged([mutable, art])).toThrow(/expected files/);
    expect(plan.verifyStaged([art, xml])).toEqual({ modId: input.modId, filesCopied: 2 });
  });

  test("requires exactly one matching digest per path", () => {
    const plan = planModInstallation(input);
    for (const files of [
      [],
      [art],
      [art, xml, { ...art, path: "old" }],
      [xml, { ...art, path: "icons/Tile 01.dds" }],
      [xml, { ...art, sha256: xml.sha256 }],
    ]) {
      expect(plan.matches(files)).toBe(false);
      expect(() => plan.verifyStaged(files)).toThrow();
    }
  });

  test("rejects ambiguous or incomplete evidence on either side", () => {
    const plan = planModInstallation(input);
    for (const files of [
      [xml, xml],
      [art, art],
      [{ ...xml, sha256: "bad" }],
      [xml, { ...xml, path: "xml" }],
      [{ ...xml, path: "xml" }, xml],
      ...["", "/", "x/", "/x", "x//y", "x/../y", "./y", "x\\y", "C:/x", "x\0y"].map((path) => [
        { ...xml, path },
      ]),
    ]) {
      expect(() => planModInstallation({ ...input, files })).toThrow();
      expect(() => plan.matches(files)).toThrow();
      expect(() => plan.verifyStaged(files)).toThrow();
    }
  });

  test("rejects an empty install and identities that do not name one mod", () => {
    expect(() => planModInstallation({ ...input, files: [] })).toThrow(/empty/);
    for (const modId of ["", ".", "..", "../test", "one/two", "one\\two"]) {
      expect(() => planModInstallation({ ...input, modId })).toThrow(/Invalid mod id/);
    }
  });
});
