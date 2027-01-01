import { type CreateClientOptions, createClient } from "@civ7/controller/client";
import {
  type GameReply,
  type PingReply,
  parseControllerRequest,
  parseGameReply,
  parseReply,
  parseShellReply,
  type ShellReply,
} from "@civ7/controller-wire";
import { ORPCError } from "@orpc/server";

export type ReadDocument = CreateClientOptions["deps"]["instance"];

/** Only the realm constructs a Controller client. The host supplies JSON data. */
export function createRealmEntry(current: ReadDocument) {
  const client = createClient({ deps: { instance: current } });
  return async function enter(raw: unknown): Promise<PingReply | GameReply | ShellReply> {
    const request = parseControllerRequest(raw);
    const ping = request.operation === "instance.ping";
    const { version, requestId, realm, operation } = request;
    const expectedBoot = "expectedBoot" in request ? request.expectedBoot : undefined;
    const reply = (
      boot: string,
      result: PingReply["result"] | GameReply["result"] | ShellReply["result"]
    ) => {
      const data = { version, requestId, realm, operation, boot, result };
      if (!ping && realm === "shell") return parseShellReply(request, data);
      return ping ? parseReply(request, data) : parseGameReply(request, data);
    };
    const document = current();
    if (!document || document.realm !== realm || !document.boot)
      throw new Error("Controller unavailable");
    const boot = document.boot;
    if (expectedBoot !== undefined && expectedBoot !== boot)
      return reply(boot, { kind: "replaced" });
    try {
      if (request.operation === "instance.ping") {
        const evidence = await client.instance.ping({ realm, expectedBoot: boot });
        if (evidence.realm !== realm || evidence.boot !== boot) throw new Error();
        if (realm === "shell") return reply(evidence.boot, { kind: "shell" });
        if (typeof evidence.gameActive !== "boolean") throw new Error();
        return reply(evidence.boot, { kind: "observed", gameActive: evidence.gameActive });
      }
      const target = { expectedBoot: request.expectedBoot };
      if (request.operation === "shell.sessionObserve") {
        const read = await client.shell.sessionObserve(target);
        return reply(read.boot, { kind: "observed", evidence: read.evidence });
      }
      if (request.operation === "game.sessionObserve") {
        const read = await client.game.sessionObserve(target);
        return reply(read.boot, { kind: "observed", evidence: read.evidence });
      }
      if (request.operation === "shell.exitToDesktop") {
        const send = await client.shell.exitToDesktop({ ...target, requestId });
        return reply(send.boot, send.receipt);
      }
      if (request.operation === "shell.setupInspect") {
        const read = await client.shell.setupInspect({ ...target, requestId, ...request.input });
        return reply(read.boot, { kind: "observed", evidence: read.evidence });
      }
      if (request.operation === "shell.setupApply") {
        const send = await client.shell.setupApply({ ...target, requestId, ...request.input });
        return reply(send.boot, send.receipt);
      }
      if (request.operation === "shell.hostStart") {
        const send = await client.shell.hostStart({ ...target, requestId, ...request.input });
        return reply(send.boot, send.receipt);
      }
      if (request.operation === "shell.namedInspect") {
        const read = await client.shell.namedInspect({ ...target, ...request.input });
        return reply(read.boot, { kind: "observed", evidence: read.evidence });
      }
      if (request.operation === "shell.namedApply") {
        const send = await client.shell.namedApply({ ...target, requestId, ...request.input });
        return reply(send.boot, send.receipt);
      }
      if (request.operation === "shell.namedHost") {
        const send = await client.shell.namedHost({ ...target, requestId, ...request.input });
        return reply(send.boot, send.receipt);
      }
      if (request.operation === "shell.moduleStatus") {
        const read = await client.shell.moduleStatus({ ...target, query: request.input });
        return reply(read.boot, { kind: "observed", evidence: read.evidence });
      }
      if (request.operation === "shell.mapEligibility") {
        const read = await client.shell.mapEligibility({ ...target, query: request.input });
        return reply(read.boot, { kind: "observed", evidence: read.evidence });
      }
      if (request.operation === "shell.mapSelection") {
        const read = await client.shell.mapSelection(target);
        return reply(read.boot, { kind: "observed", evidence: read.evidence });
      }
      if (request.operation === "game.turnObserve") {
        const read = await client.game.turnObserve(target);
        return reply(read.boot, { kind: "observed", evidence: read.evidence });
      }
      if (request.operation === "game.autoplayObserve") {
        const read = await client.game.autoplayObserve(target);
        return reply(read.boot, { kind: "observed", evidence: read.evidence });
      }
      switch (request.operation) {
        case "game.beginObserve": {
          const read = await client.game.beginObserve({ ...target, ...request.input });
          return reply(read.boot, { kind: "observed", evidence: read.evidence });
        }
        case "game.beginSend": {
          const send = await client.game.beginSend({ ...target, requestId, ...request.input });
          return reply(send.boot, send.receipt);
        }
        case "game.returnToMenuObserve": {
          const read = await client.game.returnToMenuObserve({ ...target, ...request.input });
          return reply(read.boot, { kind: "observed", evidence: read.evidence });
        }
        case "game.returnToMenuSend": {
          const send = await client.game.returnToMenuSend({
            ...target,
            requestId,
            ...request.input,
          });
          return reply(send.boot, send.receipt);
        }
        case "game.restartObserve": {
          const read = await client.game.restartObserve({ ...target, ...request.input });
          return reply(read.boot, { kind: "observed", evidence: read.evidence });
        }
        case "game.restartSend": {
          const send = await client.game.restartSend({ ...target, requestId, ...request.input });
          return reply(send.boot, send.receipt);
        }
        case "game.unitPath": {
          const read = await client.game.unitPath({ ...target, query: request.input });
          return reply(read.boot, { kind: "observed", evidence: read.evidence });
        }
        case "game.mapSummary": {
          const read = await client.game.mapSummary({ ...target, query: request.input });
          return reply(read.boot, { kind: "observed", evidence: read.evidence });
        }
        case "game.mapGrid": {
          const read = await client.game.mapGrid({ ...target, query: request.input });
          return reply(read.boot, { kind: "observed", evidence: read.evidence });
        }
        case "game.mapVisibility": {
          const read = await client.game.mapVisibility({ ...target, query: request.input });
          return reply(read.boot, { kind: "observed", evidence: read.evidence });
        }
        case "game.unitReady": {
          const read = await client.game.unitReady({ ...target, query: request.input });
          return reply(read.boot, { kind: "observed", evidence: read.evidence });
        }
        case "game.cityReady": {
          const read = await client.game.cityReady({ ...target, query: request.input });
          return reply(read.boot, { kind: "observed", evidence: read.evidence });
        }
        case "game.notificationsObserve": {
          const read = await client.game.notificationsObserve({ ...target, query: request.input });
          return reply(read.boot, { kind: "observed", evidence: read.evidence });
        }

        case "game.turnSend": {
          const send = await client.game.turnSend({ ...target, ...request.input });
          return reply(send.boot, send.receipt);
        }
        case "game.autoplayStart": {
          const send = await client.game.autoplayStart({ ...target, ...request.input });
          return reply(send.boot, send.receipt);
        }
        case "game.autoplayConfigure": {
          const send = await client.game.autoplayConfigure({ ...target, ...request.input });
          return reply(send.boot, send.receipt);
        }
        case "game.autoplayStop": {
          const send = await client.game.autoplayStop({ ...target, ...request.input });
          return reply(send.boot, send.receipt);
        }
      }
    } catch (error) {
      if (error instanceof ORPCError && error.defined) {
        if (error.code === "REPLACED" && expectedBoot !== undefined)
          return reply(error.data.actualBoot, { kind: "replaced" });
        if (ping && error.code === "ACTIVITY_UNAVAILABLE" && error.data.observedBoot === boot)
          return reply(boot, { kind: "unavailable" });
        if (!ping) {
          if (operation === "shell.setupInspect" && error.code === "UNAVAILABLE")
            return reply(boot, { kind: "refused", reason: "unavailable", ...error.data });
          if (operation === "shell.namedInspect" && error.code === "UNAVAILABLE")
            return reply(boot, { kind: "refused", reason: "unavailable", check: error.data.check });
          if (error.code === "UNAVAILABLE")
            return reply(boot, { kind: "refused", reason: "unavailable" });
          if (error.code === "BLOCKED") return reply(boot, { kind: "refused", reason: "blocked" });
          if (error.code === "CHANGED") return reply(boot, { kind: "refused", reason: "changed" });
        }
      }
      throw new Error("No qualified Controller reply");
    }
  };
}
