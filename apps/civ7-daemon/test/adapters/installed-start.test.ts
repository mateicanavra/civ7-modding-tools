import { createSharedController } from "@civ7/controller-link";
import { Effect } from "effect";
import { expect, it, vi } from "vitest";
import { createInstalledStart } from "../../src/runtime/adapters/installed-start.js";

const input = {
  requestId: "draft-A",
  modId: "other-map",
  mapSize: "MAPSIZE_LARGE",
  mapSeed: -1486618096,
  gameSeed: -1486618097,
};
const mapScript = "{other-map}/maps/other.js";
const target = { realm: "shell", boot: "shell-a", epoch: 3 } as const;

it.each(["verified", "legacy", "wrong-id", "replaced-shell"])(
  "only reports named inspection refusals from the pinned read (%s)",
  async (mode) => {
    const controller = createSharedController({
      execute: () => Effect.die("Unexpected transport"),
    });
    const ping = vi.spyOn(controller.instance, "ping").mockReturnValue(
      Effect.succeed({
        status: "matched",
        target,
        requestId: input.requestId,
        value: { kind: "shell" },
      } as const)
    );
    const value = {
      kind: "refused",
      reason: "unavailable",
      ...(mode === "legacy" ? {} : { check: "size-defaults" as const }),
    } as const;
    const inspect = vi.spyOn(controller.shell, "namedInspect").mockReturnValue(
      Effect.succeed({
        status: "matched",
        requestId: mode === "wrong-id" ? "other" : input.requestId,
        target: mode === "replaced-shell" ? { ...target, boot: "shell-b" } : target,
        value,
      } as const)
    );
    const apply = vi.spyOn(controller.shell, "namedApply");
    const host = vi.spyOn(controller.shell, "namedHost");
    const start = createInstalledStart(() => controller, {
      directory: "/unused",
      path: "/unused",
      dev: 0n,
      ino: 0n,
    });
    expect(await start.prepare(input, mapScript)).toEqual(
      mode === "verified" || mode === "legacy"
        ? { kind: "refused", reason: mode === "legacy" ? "shell-unavailable" : "size-defaults" }
        : null
    );
    expect(ping).toHaveBeenCalledTimes(1);
    expect(inspect).toHaveBeenCalledTimes(1);
    expect(apply).not.toHaveBeenCalled();
    expect(host).not.toHaveBeenCalled();
  }
);
