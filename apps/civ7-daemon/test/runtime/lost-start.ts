import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import { createLocalClient } from "@civ7/local-api/client";
import { startDaemon } from "../../server.js";
import { invokeCli } from "./cli.js";
import { controllerPeer } from "./controller-peer.js";
import { qualifyInterruptedStart } from "./interrupted-start.js";

type Fixture = Parameters<typeof startDaemon>[0];
const start = ["autoplay", "--action", "start", "--turns", "1"];

// Let the real daemon finish and persist the outcome. Lose only the reply to the CLI.
async function startWithoutReply(config: Fixture, origin: string) {
  const completed = Promise.withResolvers<string>();
  let calls = 0;
  const proxy = createServer(async (request, response) => {
    try {
      assert.equal(++calls, 1);
      assert.equal(request.url, "/rpc/autoplay/start");
      assert.equal(request.method, "POST");
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(chunk);
      const result = await fetch(origin + request.url, {
        method: request.method,
        headers: {
          authorization: request.headers.authorization ?? "",
          "content-type": request.headers["content-type"] ?? "",
        },
        body: Buffer.concat(chunks),
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      });
      assert.equal(result.status, 200);
      const { json } = JSON.parse(await result.text());
      assert.equal(json.status, "confirmed");
      assert.equal(json.reason, "activated");
      completed.resolve(json.requestId);
    } catch (error) {
      completed.reject(error);
    } finally {
      response.destroy();
    }
  });
  proxy.listen(0, "127.0.0.1");
  await once(proxy, "listening");
  const timer = setTimeout(
    () => completed.reject(new Error("CLI start never reached the daemon.")),
    15000
  );
  try {
    const address = proxy.address();
    assert(address && typeof address !== "string");
    const [lost, id] = await Promise.all([
      invokeCli(config, "http://127.0.0.1:" + address.port, start, 1),
      completed.promise,
    ]);
    assert.equal(calls, 1);
    assert.equal(lost.ok, false);
    assert.equal(lost.result.requestId, id);
    assert.equal(lost.result.status, "uncertain");
    assert.equal(lost.result.noRepeat, true);
    return id;
  } finally {
    clearTimeout(timer);
    proxy.closeAllConnections();
    proxy.close();
  }
}

export async function qualifyLostStart(root: string) {
  await qualifyInterruptedStart(join(root, "interrupted"));
  const modsDirectory = join(root, "Mods");
  await mkdir(modsDirectory, { recursive: true });
  const peer = await controllerPeer();
  const config = {
    repoRoot: root,
    modsDirectory,
    coordinationRoot: join(root, "state"),
    port: 0,
    token: randomUUID(),
    tunerPort: peer.port,
  };
  const activations = () =>
    peer.calls.filter(([key, value]) => key === "active" && value === true).length;
  try {
    const first = await startDaemon(config);
    const id = await startWithoutReply(config, first.origin).finally(first.stop);
    await peer.assertReleased();
    assert.equal(activations(), 1);
    peer.completeTurn();
    const afterStart = peer.calls.length;
    const next = await startDaemon(config);
    const cli = (args: string[], code: number) => invokeCli(config, next.origin, args, code);
    try {
      // Recovery is an authenticated receipt read. It must not contact the game.
      const lookup = ["autoplay", "--action", "start-receipt", "--request-id", id];
      const sockets = peer.connections();
      const a = (await cli(lookup, 0)).result;
      assert.equal(a.receipt.requestId, id);
      assert.equal(peer.connections(), sockets);
      const status = await cli(["autoplay"], 0);
      assert.equal(status.result.reason, "inactive");
      const retry = await cli(start, 1);
      assert.equal(retry.result.reason, "prior-start-review-required");
      assert.notEqual(retry.result.requestId, id);
      assert.equal(retry.result.priorStart.requestId, id);
      assert.equal(retry.result.priorStart.status, "confirmed");
      assert.deepEqual(a.receipt, retry.result.priorStart);
      assert.deepEqual(a.decisionAfter, retry.result.decisionAfter);
      assert.equal(a.decisionAfter.requestId, id);
      const reviewed = [...start, "--new-decision-after", JSON.stringify(a.decisionAfter)];
      const b = await cli([...reviewed, "--return-as-player", "1"], 1);
      assert.equal(b.result.reason, "wrong-return-player");
      assert.equal(b.result.dispatch, "not-dispatched");
      const stale = (await cli(reviewed, 1)).result;
      assert.equal(stale.reason, "prior-start-review-required");
      assert.deepEqual(stale.priorStart, a.receipt);
      assert.deepEqual(stale.refusedSuccessor, b.result);
      assert.equal(stale.decisionAfter.requestId, id);
      assert.notEqual(stale.decisionAfter.revision, a.decisionAfter.revision);
      assert.equal(peer.calls.length, afterStart);
      const fresh = await cli(
        [
          ...start,
          "--observe-as-player",
          "2",
          "--new-decision-after",
          JSON.stringify(stale.decisionAfter),
        ],
        0
      );
      assert.equal(fresh.result.reason, "activated");
      assert.equal(activations(), 2);
      const historical = (await cli(lookup, 0)).result;
      assert.deepEqual(historical.receipt, a.receipt);
      assert.equal(historical.decisionAfter, null);

      // The new document sees observer 2. A request cannot grant that observer
      // the right to redirect a running game that should return to player 0.
      const client = createLocalClient({
        url: next.origin + "/rpc",
        headers: { authorization: "Bearer " + config.token },
      });
      assert.equal(fresh.result.after.playerId, 2);
      assert.equal(fresh.result.after.returnAsPlayer, 0);
      await peer.replaceDocument();
      const before = peer.calls.length;
      for (const action of ["stop", "configure"] as const) {
        const denied = await client.autoplay[action]({
          requestId: randomUUID(),
          returnAsPlayer: 2,
        });
        assert.equal(denied.status, "refused");
        assert.equal(denied.dispatch, "not-dispatched");
      }
      peer.clearObserver();
      const unassigned = await client.autoplay.stop({ requestId: randomUUID() });
      assert.equal(unassigned.status, "refused");
      assert.equal(unassigned.dispatch, "not-dispatched");
      assert.equal(peer.calls.length, before);
      assert.equal(
        (await client.autoplay.startReceipt({})).receipt?.requestId,
        fresh.result.requestId
      );
    } finally {
      await next.stop();
    }
    await peer.assertReleased();
  } finally {
    peer.close();
  }
}
