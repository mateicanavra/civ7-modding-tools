import { expect, test } from "bun:test";
import { canonicalValueDigest } from "@civ7/studio-run-workspace";
import { fixture } from "../support/service/fixture.js";

test("the same request ID recovers three original action records without a current game", async () => {
  const {
    client: { session },
    disk,
    calls,
  } = fixture();
  const requestId = "shared-id";
  const expectedTarget = {
    serverInstanceId: "previous",
    target: { realm: "game" as const, boot: "old", epoch: 3 },
  };
  const restart = { requestId, expectedTarget };
  const begin = { ...restart, action: "begin" as const };
  const menu = {
    requestId,
    action: "returnToMenu" as const,
    expectedTarget: { ...expectedTarget, playerId: 1, turn: 12 },
  };
  // Seed the previous storage layout directly. Including the new procedure
  // path in either the key or the digest would strand an admitted action.
  for (const [kind, input] of [
    ["begin", begin],
    ["restart", restart],
    ["returnToMenu", menu],
  ] as const) {
    disk.set(kind + "/" + requestId, {
      key: { kind, requestId },
      revision: "original",
      content: JSON.stringify({
        kind,
        actor: "editor",
        target: { game: "game" },
        serverInstanceId: "previous",
        serverStartedAt: "before",
        createdAt: 1,
        updatedAt: 2,
        fingerprint: canonicalValueDigest(input),
        receipt: { requestId, status: "running" },
      }),
    });
  }
  const spent = { requestId, dispatch: "indeterminate", reason: "dispatch-unverified" } as const;
  expect(await session.beginReceipt(begin)).toEqual(spent);
  expect(await session.restartReceipt(restart)).toEqual(spent);
  expect(await session.returnToMenuReceipt(menu)).toEqual(spent);
  expect(await session.sendBegin(begin)).toEqual(spent);
  expect(await session.sendRestart(restart)).toEqual(spent);
  expect(await session.sendReturnToMenu(menu)).toEqual(spent);
  expect(calls).toEqual([]);
});
