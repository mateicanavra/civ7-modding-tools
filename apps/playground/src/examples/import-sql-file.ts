import {
  ACTION_GROUP,
  ACTION_GROUP_ACTION,
  ACTION_GROUP_BUNDLE,
  CivilizationBuilder,
  ImportFileBuilder,
  Mod,
  TAG_TRAIT,
} from "@mateicanavra/civ7-sdk";
import { exampleAsset } from "../asset.js";

const mod = new Mod({
  id: "mod-test",
  version: "1",
});

const sqlFile = new ImportFileBuilder({
  content: exampleAsset("example.sql"),
  actionGroups: [ACTION_GROUP.SHELL, ACTION_GROUP.AGE_ANTIQUITY_CURRENT],
  actionGroupActions: [ACTION_GROUP_ACTION.UPDATE_TEXT],
});

mod.add([sqlFile]);

mod.build("./dist");
