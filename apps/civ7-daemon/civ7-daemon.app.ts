import { civ7Local } from "@civ7/local-api";
import { studio } from "@civ7/web-mapgen-studio";
import { defineApp } from "@habitat-ai/sdk/app";

/** Both interactive and automated clients reach this one service graph. */
export function daemonApp(options: Parameters<typeof civ7Local>[0], withEditor: boolean) {
  const internal = civ7Local(options);
  const editor = withEditor ? studio() : undefined;
  const app = defineApp({ id: "civ7-daemon", plugins: editor ? [editor, internal] : [internal] });
  return { app, internal, editor };
}
