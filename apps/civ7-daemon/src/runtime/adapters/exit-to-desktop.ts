import { isDeepStrictEqual } from "node:util";
import type { createSharedController } from "@civ7/controller-link";
import type { OperationsAdapters } from "@civ7/operations/client";
import { controllerRunner } from "./controller-runner.js";

/** Pin one document. The Controller checks the native menu immediately before Exit. */
export function createExitToDesktop(
  controller: () => ReturnType<typeof createSharedController>
): NonNullable<OperationsAdapters["exitToDesktop"]> {
  return {
    async observeShell(requestId) {
      const ping = await controllerRunner()(
        controller().instance.ping({ requestId, realm: "shell" })
      );
      if (
        ping.status !== "matched" ||
        ping.requestId !== requestId ||
        ping.value.kind !== "shell" ||
        ping.target.realm !== "shell"
      )
        return null;
      return { realm: "shell", boot: ping.target.boot, epoch: ping.target.epoch };
    },
    async request(requestId, target) {
      const reply = await controllerRunner()(
        controller().shell.exitToDesktop({ requestId, target })
      );
      if (reply.status === "refused" || reply.status === "unavailable") return "not-dispatched";
      if (
        reply.status !== "matched" ||
        reply.requestId !== requestId ||
        !isDeepStrictEqual(reply.target, target)
      )
        return "indeterminate";
      if (reply.value.kind === "dispatched") return "sent";
      if (reply.value.kind === "refused" || reply.value.kind === "replaced")
        return "not-dispatched";
      return "indeterminate";
    },
  };
}
