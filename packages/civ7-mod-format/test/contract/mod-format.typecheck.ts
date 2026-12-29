import { type ModInfo, renderEnglishText, renderModInfo } from "@civ7/mod-format";

declare const contribution: ModInfo;
declare const payloads: readonly {
  readonly relativePath: string;
  readonly content: string | Uint8Array;
}[];
const manifest: string = renderModInfo(
  contribution,
  payloads.map((file) => file.relativePath)
);
const localization: string = renderEnglishText([{ tag: "LOC_EXAMPLE", text: "A & B" }]);

// @ts-expect-error Supply an inventory; a manifest cannot open a directory.
renderModInfo(contribution);
// @ts-expect-error A path is not a list of file names.
renderModInfo(contribution, "data/civ.xml");
// @ts-expect-error UI script registration is not an arbitrary script execution request.
const invalid: ModInfo["groups"][number]["actions"][number] = { kind: "Execute", items: ["x.js"] };
// @ts-expect-error Native game loading and front-end loading are distinct scopes.
const unknownScope: ModInfo["groups"][number]["scope"] = "all";
