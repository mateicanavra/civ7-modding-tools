import type { appUiCalls, catalog, ShippedUiCall } from "@civ7/game-api/catalog";
import type { provenance } from "@civ7/game-api/provenance";

type Catalog = typeof catalog;
type Provenance = typeof provenance;
type SchemaVersions = [Catalog["schemaVersion"], Provenance["schemaVersion"]];
declare const schemaVersions: SchemaVersions;
void schemaVersions;

// Check Controller's evidence without declaring a host, granting a call or
// importing a value. A missing site must break its positive witness.
type Assert<T extends true> = T;
type Observed<Site, Shape> = [Extract<Site, Shape>] extends [never] ? false : true;
type Menu = ShippedUiCall<"/core/ui/shell/main-menu/main-menu.js">;
type Pause = ShippedUiCall<"/base-standard/ui-next/screens/pause-menu/pause-menu-model.js">;
type Begin = ShippedUiCall<"/base-standard/ui-next/screens/load-screen/load-screen-model.js">;
type Host = ShippedUiCall<"/base-standard/ui/automation/automation-base-play-game.js">;
type NoPayload<Selector extends string> = {
  receiver: "engine";
  member: "call";
  selector: Selector;
  argumentCount: 1;
  operandCount: 0;
  resultUse: "discarded";
};
type Capability = Assert<
  Observed<Menu, { receiver: "UI"; member: "canExitToDesktop"; argumentCount: 0 }>
>;
type Desktop = Assert<Observed<Menu, NoPayload<"exitToDesktop">>>;
type Start = Assert<Observed<Menu, NoPayload<"startGame">>>;
type ReturnToMenu = Assert<Observed<Pause, NoPayload<"exitToMainMenu">>>;
type InGameDesktop = Assert<Observed<Pause, NoPayload<"exitToDesktop">>>;
type Enter = Assert<Observed<Begin, { receiver: "UI"; member: "notifyUIReady"; argumentCount: 0 }>>;
type Restart = Assert<
  Observed<Pause, { receiver: "Network"; member: "restartGame"; argumentCount: 0 }>
>;
type HostGame = Assert<
  Observed<Host, { receiver: "Network"; member: "hostGame"; argumentCount: 1 }>
>;
type Modules = (typeof appUiCalls.modules)[number];
type GameBody = Assert<
  Observed<
    Modules,
    {
      id: "/base-standard/ui-next/screens/pause-menu/pause-menu-model.js";
      staticImports: "game";
      declarations: "neither";
    }
  >
>;
type Automation = Assert<
  Observed<
    Modules,
    {
      id: "/base-standard/ui/automation/automation-base-play-game.js";
      staticImports: "neither";
    }
  >
>;

// @ts-expect-error The pause-menu selector is absent from this shell caller.
type WrongCaller = Assert<Observed<Menu, NoPayload<"exitToMainMenu">>>;
// @ts-expect-error The selector itself is an engine.call argument.
type WrongCount = Assert<Observed<Menu, { selector: "exitToDesktop"; argumentCount: 0 }>>;
// @ts-expect-error Desktop exit takes no observed payload here.
type WrongPayload = Assert<Observed<Menu, { selector: "exitToDesktop"; operandCount: 1 }>>;
// @ts-expect-error Restart is a direct Network call.
type WrongReceiver = Assert<Observed<Pause, { receiver: "UI"; member: "restartGame" }>>;
type Speech = ShippedUiCall<"/core/ui/accessibility/cohtml-speech-api.js">;
type Dynamic = Assert<Observed<Speech, { selector: null }>>;
// @ts-expect-error A dynamic selector cannot verify any named method.
type NoLiteral = Assert<Observed<Speech, { selector: string }>>;
// @ts-expect-error An unknown module cannot contribute a signature.
type NoModule = ShippedUiCall<"/core/ui/missing.js">;
// @ts-expect-error Metadata does not introduce an engine global.
type NoEngine = typeof engine.call;
