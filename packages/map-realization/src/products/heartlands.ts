import definition from "@civ7/orison-heartlands";
import { heartlandsRelease } from "@civ7/orison-heartlands/catalog";
import type { HostDeclaration } from "../declarations.js";

const { id, name, description, authors } = definition;

export const heartlandsHost: HostDeclaration = {
  definition,
  pack: null,
  ...heartlandsRelease,
  program: {
    definition: "@civ7/orison-heartlands",
    emittedSuffix: "/dist/map.js",
    inputDigest: "heartlandsSha256",
    programDigest: "heartlandsProgramSha256",
    minify: true,
  },
  module: {
    id,
    version: 1,
    properties: { name, description, authors, package: "Mod" },
    dependencies: [{ id: "base-standard", title: "LOC_MODULE_BASE_STANDARD_NAME" }],
  },
};
