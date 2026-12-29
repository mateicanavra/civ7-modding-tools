import { civ7Local } from "@civ7/local-api";
import { defineApp } from "@habitat-ai/sdk/app";

/** Both interactive and automated clients reach this one service graph. */
export function daemonApp(options: Parameters<typeof civ7Local>[0]) {
  return defineApp({ id: "civ7-daemon", plugins: [civ7Local(options)] });
}
