import { expect, test } from "bun:test";
import type { CityEvidence, NotificationsEvidence, UnitEvidence } from "@civ7/controller-wire";
import type { Controller } from "../../src/client.js";
import { actor, client, observed, ready } from "../support/service/recording.js";

const request = { requestId: "watch" };
const base = { turn: 41, playerId: 0, truncated: false };
const notices: NotificationsEvidence = {
  ...base,
  turnDate: "1000",
  blocker: null,
  blockingNotificationId: null,
  selectedUnitId: null,
  selectedCityId: null,
  firstReadyUnitId: null,
  notifications: [],
};
const unit: UnitEvidence = {
  ...base,
  unit: { typeName: "scout", location: null, damage: 0, movesRemaining: 1 },
  unitId: { owner: 0, id: 2 },
  legalOperations: null,
  promotionReadiness: null,
  nearby: null,
};
const city: CityEvidence = {
  ...base,
  city: { name: "Rome", location: null, population: 3, isTown: false },
  cityId: { owner: 0, id: 3 },
  legalOperations: null,
  productionCandidates: null,
  townFocusOptions: null,
  populationPlacement: null,
};
const sources = {
  turnObserve: (call) => observed(call, ready),
  notificationsObserve: (call) => observed(call, notices),
  cityReady: (call) => observed(call, city),
  unitReady: (call) => observed(call, unit),
} satisfies Partial<Controller["game"]>;

test("no observation fallback when a capability is missing or invocation is unauthorized", async () => {
  expect(await client({}).notifications.current(request)).toMatchObject({
    status: "failed",
    reason: "unsupported",
  });
  expect(
    await client(sources, { ...actor, permissions: [] }).attention.priorities(request)
  ).toMatchObject({ status: "refused" });
  expect(
    await client(sources, { ...actor, target: { ...actor.target, realm: "shell" } }).city.ready(
      request
    )
  ).toMatchObject({ status: "refused" });
});

test("the requested component must belong to this player and match the observation", async () => {
  const own = { owner: 0, id: 7, type: 1 };
  const play = client({
    unitReady: (call) =>
      observed(call, {
        ...unit,
        unitId: own,
        unit: { typeName: "scout", location: null, damage: 0, movesRemaining: 2 },
      }),
  });
  expect(await play.unit.ready({ ...request, unitId: own })).toMatchObject({
    status: "confirmed",
    value: { unitId: own },
  });
  for (const change of [{ id: 8 }, { type: 3 }, { owner: 1 }]) {
    expect((await play.unit.ready({ ...request, unitId: { ...own, ...change } })).status).not.toBe(
      "confirmed"
    );
  }
  expect(await client(sources).city.ready({ ...request, cityId: own })).toMatchObject({
    status: "failed",
  });
});

test("complete compatible evidence is needed to advise ending the turn", async () => {
  const clean = await client(sources).attention.priorities(request);
  expect(clean).toMatchObject({
    value: { canEndTurn: true, priorities: [{ kind: "clean-read" }] },
  });
  for (const partial of [
    client({
      ...sources,
      notificationsObserve: (call) => observed(call, { ...notices, selectedCityId: city.cityId }),
      cityReady: (call) => observed(call, { ...city, turn: 42 }),
    }),
    client({
      ...sources,
      turnObserve: (call) => observed(call, { ...ready, canUnreadyTurn: true }),
    }),
    client({
      ...sources,
      notificationsObserve: (call) => observed(call, { ...notices, firstReadyUnitId: unit.unitId }),
      unitReady: (call) => observed({ ...call, target: { ...call.target, epoch: 2 } }, unit),
    }),
    client({
      ...sources,
      notificationsObserve: (call) => observed(call, { ...notices, truncated: true }),
    }),
  ]) {
    expect(await partial.attention.priorities(request)).toMatchObject({
      value: { canEndTurn: false },
    });
  }
  expect(
    await client(sources).attention.priorities({ ...request, includeBattlefield: true })
  ).toMatchObject({
    value: { canEndTurn: false, sourceStatus: { battlefield: "unavailable" } },
  });
});

test("a blocking notification ranks ahead of missing city evidence", async () => {
  const play = client({
    turnObserve: sources.turnObserve,
    notificationsObserve: (call) =>
      observed(call, {
        ...notices,
        selectedCityId: city.cityId,
        notifications: [
          {
            isEndTurnBlocking: true,
            notificationId: { owner: 0, id: 8 },
            typeName: "production",
            summary: "Choose production",
            message: null,
            target: null,
            canUserDismiss: false,
          },
        ],
      }),
  });
  expect(await play.attention.priorities(request)).toMatchObject({
    value: {
      canEndTurn: false,
      priorities: [
        { priority: 100, kind: "hud:production" },
        { priority: 95, kind: "runtime-state-error" },
      ],
    },
  });
});
