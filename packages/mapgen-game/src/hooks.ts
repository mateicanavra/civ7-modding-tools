import type { MapInitParams } from "@civ7/adapter";

declare const engine: {
  on(event: "RequestMapInitData", fn: (params: MapInitParams) => void): void;
  on(event: "GenerateMap", fn: () => void): void;
  call(method: "SetMapInitData", params: MapInitParams): void;
};

/** Each initialization supersedes the last, even when the new setup is rejected. */
export function registerMapHooks<Capture extends { params: MapInitParams }>(
  initialize: (params: MapInitParams) => Capture,
  generate: (capture: Capture) => void
): void {
  let current: Capture | undefined;
  engine.on("RequestMapInitData", (params) => {
    current = undefined;
    const next = initialize(params);
    engine.call("SetMapInitData", next.params);
    current = next;
  });
  engine.on("GenerateMap", () => {
    if (!current)
      throw new Error("GenerateMap fired before RequestMapInitData (no init captured).");
    generate(current);
  });
}

export { captureCiv7MapGenerationSetup } from "./capture.js";
