import { once } from "node:events";
import { type AddressInfo, createServer } from "node:net";
import { Script } from "node:vm";
import { Value } from "typebox/value";
import { describe, expect, test } from "vitest";

import {
  Civ7PlayNotificationViewInputSchema,
  type Civ7PlayNotificationViewResult,
  Civ7PlayNotificationViewResultSchema,
  getCiv7PlayNotificationView,
} from "../src/index";
import { jsonPayloadFromCommandResult } from "../src/session/command-result";

type FakeTunerServer = {
  received: string[];
  address(): AddressInfo;
  close(): Promise<void>;
};

describe("getCiv7PlayNotificationView", () => {
  test.each([
    undefined,
    1,
    100,
  ])("generated notification command parses with maxNotifications=%s", async (maxNotifications) => {
    await getCiv7PlayNotificationView(
      { maxNotifications },
      {
        executeAppUiCommand: async ({ command }) => {
          expect(() => new Script(command)).not.toThrow();
          return {
            host: "127.0.0.1",
            port: 4318,
            state: { id: "65535", name: "App UI" },
            output: [JSON.stringify(playNotificationView())],
          };
        },
        parsePlayNotificationView: (result, label) =>
          jsonPayloadFromCommandResult<Civ7PlayNotificationViewResult>(result, label),
      }
    );
  });

  test("generated first-meet hint preserves the quoted neutral response argument", async () => {
    const notificationId = { owner: 0, id: 42, type: 20 };
    const view = await getCiv7PlayNotificationView(
      {},
      {
        executeAppUiCommand: async ({ command }) => ({
          host: "127.0.0.1",
          port: 4318,
          state: { id: "65535", name: "App UI" },
          output: [
            String(
              new Script(command).runInNewContext({
                GameContext: { localPlayerID: 0, hasSentTurnComplete: () => false },
                Game: {
                  turn: 80,
                  getTurnDate: () => "2025 BCE",
                  Notifications: {
                    getIdsForPlayer: () => [notificationId],
                    getEndTurnBlockingType: () => -123,
                    findEndTurnBlocking: () => notificationId,
                    find: () => ({ Player: 1 }),
                    getType: () => -123,
                    getTypeName: () => "NOTIFICATION_PLAYER_MET",
                  },
                },
                Players: { get: () => null },
                UI: { Player: {} },
                document: {
                  querySelector: () => ({ maybeComponent: { canEndTurn: () => false } }),
                },
              })
            ),
          ],
        }),
        parsePlayNotificationView: (result, label) =>
          jsonPayloadFromCommandResult<Civ7PlayNotificationViewResult>(result, label),
      }
    );

    expect(Value.Check(Civ7PlayNotificationViewResultSchema, view)).toBe(true);
    expect(view.notifications[0]?.decision).toMatchObject({
      category: "first-meet-diplomacy",
      commonActions: [{ argsShape: '{ metPlayerId, response: "neutral" }' }],
    });
  });

  test.each([
    0, 7,
  ])("generated first-meet costs use all three response types and local player %s", async (localPlayerId) => {
    const { view, nativeCalls } = await generatedFirstMeetView({
      localPlayerId,
      enums: {
        PLAYER_REALATIONSHIP_FIRSTMEET_FRIENDLY: 0,
        PLAYER_REALATIONSHIP_FIRSTMEET_NEUTRAL: 101,
        PLAYER_REALATIONSHIP_FIRSTMEET_UNFRIENDLY: 202,
      },
    });

    expect(nativeCalls).toEqual([
      [0, localPlayerId],
      [101, localPlayerId],
      [202, localPlayerId],
    ]);
    expect(Value.Check(Civ7PlayNotificationViewResultSchema, view)).toBe(true);
    expect(view.notifications[0]?.details).toMatchObject({
      kind: "first-meet-diplomacy",
      player2: 1,
      responses: [
        { response: "friendly", influenceCost: 3, relationshipDelta: 4 },
        { response: "neutral", influenceCost: 0, relationshipDelta: 5 },
        { response: "unfriendly", influenceCost: 2, relationshipDelta: -6 },
      ],
    });
  });

  test.each([
    { label: "absent namespace", enums: undefined },
    { label: "missing keys", enums: {} },
    ...[
      { label: "undefined", value: undefined },
      { label: "null", value: null },
      { label: "empty string", value: "" },
      { label: "numeric string", value: "0" },
      { label: "boolean", value: false },
      { label: "object", value: {} },
      { label: "array", value: [] },
      { label: "NaN", value: Number.NaN },
      { label: "positive infinity", value: Number.POSITIVE_INFINITY },
      { label: "negative infinity", value: Number.NEGATIVE_INFINITY },
    ].map(({ label, value }) => ({
      label,
      enums: {
        PLAYER_REALATIONSHIP_FIRSTMEET_FRIENDLY: value,
        PLAYER_REALATIONSHIP_FIRSTMEET_NEUTRAL: value,
        PLAYER_REALATIONSHIP_FIRSTMEET_UNFRIENDLY: value,
      },
    })),
  ])("generated first-meet costs never call native for unavailable enum: $label", async ({
    enums,
  }) => {
    const { view, nativeCalls } = await generatedFirstMeetView({ localPlayerId: 7, enums });

    expect(nativeCalls).toEqual([]);
    expect(Value.Check(Civ7PlayNotificationViewResultSchema, view)).toBe(true);
    expect(view.notifications[0]?.details).toMatchObject({
      responses: [
        { response: "friendly", influenceCost: null, relationshipDelta: null },
        { response: "neutral", influenceCost: null, relationshipDelta: null },
        { response: "unfriendly", influenceCost: null, relationshipDelta: null },
      ],
    });
  });

  test("generated first-meet costs skip only the unavailable response type", async () => {
    const { nativeCalls } = await generatedFirstMeetView({
      localPlayerId: 7,
      enums: {
        PLAYER_REALATIONSHIP_FIRSTMEET_FRIENDLY: 0,
        PLAYER_REALATIONSHIP_FIRSTMEET_NEUTRAL: null,
        PLAYER_REALATIONSHIP_FIRSTMEET_UNFRIENDLY: 202,
      },
    });

    expect(nativeCalls).toEqual([
      [0, 7],
      [202, 7],
    ]);
  });

  test.each([
    { label: "undefined", value: undefined },
    { label: "null", value: null },
    { label: "empty string", value: "" },
    { label: "numeric string", value: "7" },
    { label: "boolean", value: false },
    { label: "object", value: {} },
    { label: "array", value: [] },
    { label: "NaN", value: Number.NaN },
    { label: "positive infinity", value: Number.POSITIVE_INFINITY },
    { label: "negative infinity", value: Number.NEGATIVE_INFINITY },
  ])("generated first-meet costs never call native for unavailable local player: $label", async ({
    value,
  }) => {
    const { view, nativeCalls } = await generatedFirstMeetView({
      localPlayerId: value,
      enums: {
        PLAYER_REALATIONSHIP_FIRSTMEET_FRIENDLY: 0,
        PLAYER_REALATIONSHIP_FIRSTMEET_NEUTRAL: 101,
        PLAYER_REALATIONSHIP_FIRSTMEET_UNFRIENDLY: 202,
      },
    });

    expect(nativeCalls).toEqual([]);
    expect(view.notifications[0]?.details).toMatchObject({
      responses: [
        { response: "friendly", influenceCost: null, relationshipDelta: null },
        { response: "neutral", influenceCost: null, relationshipDelta: null },
        { response: "unfriendly", influenceCost: null, relationshipDelta: null },
      ],
    });
  });

  test("keeps procedure input bounded and context-owned", () => {
    expect(Value.Check(Civ7PlayNotificationViewInputSchema, {})).toBe(true);
    expect(Value.Check(Civ7PlayNotificationViewInputSchema, { maxNotifications: 25 })).toBe(true);
    expect(Value.Check(Civ7PlayNotificationViewInputSchema, { maxNotifications: 0 })).toBe(false);
    expect(Value.Check(Civ7PlayNotificationViewInputSchema, { maxNotifications: 101 })).toBe(false);
    expect(Value.Check(Civ7PlayNotificationViewInputSchema, { host: "127.0.0.1" })).toBe(false);
    expect(Value.Check(Civ7PlayNotificationViewInputSchema, { port: 4318 })).toBe(false);
    expect(Value.Check(Civ7PlayNotificationViewInputSchema, { state: { name: "App UI" } })).toBe(
      false
    );
    expect(
      Value.Check(Civ7PlayNotificationViewInputSchema, { rawCommand: "readPlayNotifications()" })
    ).toBe(false);
  });

  test("materializes play notifications with decision hints", async () => {
    const server = await startPlayNotificationTunerServer();
    try {
      const { port } = server.address();
      const view = await getCiv7PlayNotificationView({
        host: "127.0.0.1",
        port,
        timeoutMs: 1_000,
      });

      expect(view).toMatchObject({
        state: { id: "65535", name: "App UI" },
        localPlayerId: 0,
        blocker: { ok: true, value: -2026570723 },
        blockingNotificationId: { ok: true, value: { owner: 0, id: 42, type: 20 } },
        notifications: [
          {
            typeName: "NOTIFICATION_CHOOSE_TOWN_PROJECT",
            isEndTurnBlocking: true,
            decision: {
              category: "town-focus",
              operationFamily: "city-command",
              operationType: "CHANGE_GROWTH_MODE",
              requiredInputs: expect.arrayContaining([expect.objectContaining({ name: "City" })]),
              commonActions: expect.arrayContaining([
                expect.objectContaining({
                  label: "Set town focus",
                  operationFamily: "city-command",
                  operationType: "CHANGE_GROWTH_MODE",
                  argsShape: "{ Type, ProjectType, City }",
                }),
              ]),
            },
          },
        ],
        hud: {
          nextDecision: {
            category: "town-focus",
            isEndTurnBlocking: true,
          },
        },
      });
      expect(Value.Check(Civ7PlayNotificationViewResultSchema, view)).toBe(true);
      expect(
        Value.Check(Civ7PlayNotificationViewResultSchema, {
          ...view,
          rawCommand: "readPlayNotifications()",
        })
      ).toBe(false);
      expect(
        Value.Check(Civ7PlayNotificationViewResultSchema, {
          ...view,
          notifications: [
            {
              ...view.notifications[0],
              decision: {
                ...view.notifications[0]?.decision,
                cli: "game play ready-city --json",
              },
            },
          ],
        })
      ).toBe(false);
      expect(
        Value.Check(Civ7PlayNotificationViewResultSchema, {
          ...view,
          hud: {
            ...view.hud,
            nextDecision: {
              ...view.hud.nextDecision,
              cli: "game play ready-city --json",
            },
          },
        })
      ).toBe(false);
      expect(view.decisions.some((decision) => decision.category === "town-focus")).toBe(true);
      expect(server.received.some((message) => message.includes("readPlayNotifications"))).toBe(
        true
      );
      const notificationRead =
        server.received.find((message) => message.includes("readPlayNotifications")) ?? "";
      expect(notificationRead).toContain('document.querySelector(".action-panel")');
      expect(notificationRead).toContain("component.canEndTurn()");
      expect(notificationRead).not.toContain(
        'typeof canEndTurn === "function" ? canEndTurn() : false'
      );
      expect(notificationRead).toContain("CHOOSE_AUTO_NARRATIVE_STORY_DIRECTION");
      expect(notificationRead).toContain("getFirstPendingDiscoveryLastMetID");
      expect(notificationRead).toContain(
        'action("change tradition", "player-operation", "CHANGE_TRADITION"'
      );
      expect(notificationRead).toContain(
        'action("buy attribute node", "player-operation", "BUY_ATTRIBUTE_TREE_NODE"'
      );
      expect(notificationRead).toContain(
        'action("close tradition review", "player-operation", "CONSIDER_ASSIGN_TRADITIONS"'
      );
      expect(notificationRead).toContain(
        'action("close attribute review", "player-operation", "CONSIDER_ASSIGN_ATTRIBUTE"'
      );
      expect(notificationRead).toContain('action("expand city", "city-command", "EXPAND"');
      expect(notificationRead).toContain(
        'action("set town focus", "city-command", "CHANGE_GROWTH_MODE"'
      );
      expect(notificationRead).toContain(
        'action("close town project review", "city-operation", "CONSIDER_TOWN_PROJECT"'
      );
      expect(notificationRead).toContain(
        'action("build unit production", "city-operation", "BUILD"'
      );
      expect(notificationRead).toContain('action("build city project", "city-operation", "BUILD"');
      expect(notificationRead).toContain('"acknowledge advisor warning"');
      expect(notificationRead).not.toContain(
        'action("mark advisor warning viewed", "player-operation", "VIEWED_ADVISOR_WARNING"'
      );
      expect(notificationRead).not.toContain(
        "game play change-tradition --tradition-type <tradition-type> --action <action> --send"
      );
      expect(notificationRead).not.toContain("game play buy-attribute --node <node> --send");
      expect(notificationRead).not.toContain("game play consider-traditions --send");
      expect(notificationRead).not.toContain("game play consider-attributes --send");
      expect(notificationRead).not.toContain(
        "game play expand-city --city-id '<city-id>' --x <x> --y <y> --send"
      );
      expect(notificationRead).not.toContain(
        "game play set-town-focus --city-id '<city-id>' --growth-type <type> --project-type <project-type> --send"
      );
      expect(notificationRead).not.toContain(
        "game play consider-town-project --city-id '<city-id>' --send"
      );
      expect(notificationRead).not.toContain(
        "game play build-production --city-id '<city-id>' --unit-type <unit-type> --send"
      );
      expect(notificationRead).not.toContain(
        "game play build-production --city-id '<city-id>' --project-type <project-type> --send"
      );
      expect(notificationRead).not.toContain(
        "game play notifications advisor-warning --target '<notification-id>' --send"
      );
      expect(notificationRead).not.toContain(
        "game play advisor-warning --target '<notification-id>' --send"
      );
      expect(notificationRead).not.toContain(
        "game play change-tradition --player-id <id> --tradition-type <tradition-type> --action <action> --send"
      );
      expect(notificationRead).not.toContain(
        "game play buy-attribute --player-id <id> --node <node> --send"
      );
      expect(notificationRead).not.toContain(
        "game play notifications advisor-warning --player-id <id> --target '<notification-id>'"
      );
      expect(notificationRead).not.toContain(
        "game play advisor-warning --player-id <id> --target '<notification-id>'"
      );
      expect(notificationRead).not.toContain("set town focus and close review");
      expect(notificationRead).not.toContain("close reviewed town project");
      expect(notificationRead).not.toContain("validate tech choice");
      expect(notificationRead).not.toContain("validate culture choice");
      expect(notificationRead).not.toContain("Use a returned enabled option's cli");
      expect(notificationRead).not.toContain("Use an enabled option's cli");
      expect(notificationRead).not.toContain("use validateCli");
      expect(notificationRead).not.toContain("recommendedCli");
      expect(notificationRead).not.toContain("validate diplomacy response");
      expect(notificationRead).not.toContain("validate narrative choice");
      expect(notificationRead).not.toContain("validate city expansion");
      expect(notificationRead).not.toContain("validate production");
      expect(notificationRead).not.toContain("validate city project production");
      expect(notificationRead).not.toContain("validate tradition change");
      expect(notificationRead).not.toContain("validate attribute purchase");
      expect(notificationRead).not.toContain("when only validation");
      expect(notificationRead).not.toContain("with validation and ready send templates");
      expect(notificationRead).not.toContain("validateCli");
      expect(notificationRead).not.toContain("targetCli");
      expect(notificationRead).not.toContain("dismissalDiagnosticCli");
      expect(notificationRead).not.toContain("unprovenDismissalCli");
      expect(notificationRead).not.toContain("game play respond-diplomacy --action-id");
      expect(notificationRead).not.toContain("game play choose-tech --node");
      expect(notificationRead).not.toContain("game play choose-culture --node");
      expect(notificationRead).not.toContain("game play choose-celebration --golden-age-type");
      expect(notificationRead).not.toContain("game play choose-government --government-type");
      expect(notificationRead).not.toContain("game play choose-narrative --target-type");
      expect(notificationRead).not.toContain("game play operation --family unit --type SKIP_TURN");
      expect(notificationRead).not.toContain("game watch --count 3");
    } finally {
      await server.close();
    }
  });
});

async function generatedFirstMeetView(options: {
  localPlayerId: unknown;
  enums: Record<string, unknown> | undefined;
}): Promise<{ view: Civ7PlayNotificationViewResult; nativeCalls: unknown[][] }> {
  const notificationId = { owner: 0, id: 42, type: 20 };
  const nativeCalls: unknown[][] = [];
  const responseResults = [
    [3, 4],
    [0, 5],
    [2, -6],
  ];
  const view = await getCiv7PlayNotificationView(
    {},
    {
      executeAppUiCommand: async ({ command }) => ({
        host: "127.0.0.1",
        port: 4318,
        state: { id: "65535", name: "App UI" },
        output: [
          String(
            new Script(command).runInNewContext({
              GameContext: {
                localPlayerID: options.localPlayerId,
                hasSentTurnComplete: () => false,
              },
              ...(options.enums === undefined ? {} : { DiplomacyPlayerFirstMeets: options.enums }),
              Game: {
                turn: 80,
                getTurnDate: () => "2025 BCE",
                Diplomacy: {
                  getFirstMeetResponseCostAndRelDelta: (...args: unknown[]) => {
                    // The generated probe catches exceptions; assert the recorded calls outside it.
                    nativeCalls.push(args);
                    return responseResults[nativeCalls.length - 1];
                  },
                },
                Notifications: {
                  getIdsForPlayer: () => [notificationId],
                  getEndTurnBlockingType: () => -123,
                  findEndTurnBlocking: () => notificationId,
                  find: () => ({ Player: 1 }),
                  getType: () => -123,
                  getTypeName: () => "NOTIFICATION_PLAYER_MET",
                },
              },
              Players: { get: () => null },
              UI: { Player: {} },
              document: {
                querySelector: () => ({ maybeComponent: { canEndTurn: () => false } }),
              },
            })
          ),
        ],
      }),
      parsePlayNotificationView: (result, label) =>
        jsonPayloadFromCommandResult<Civ7PlayNotificationViewResult>(result, label),
    }
  );
  return { view, nativeCalls };
}

async function startPlayNotificationTunerServer(): Promise<FakeTunerServer> {
  const received: string[] = [];
  const server = createServer((socket) => {
    let buffer = Buffer.alloc(0);
    socket.on("data", (chunk) => {
      if (!Buffer.isBuffer(chunk)) throw new Error("Expected binary Civ7 Tuner data.");
      buffer = Buffer.concat([buffer, chunk]);
      for (;;) {
        const frame = parseRequest(buffer);
        if (!frame) return;
        buffer = buffer.subarray(frame.bytesRead);
        received.push(frame.message);
        if (frame.message === "LSQ:") {
          socket.write(encodeResponse(frame.listenerId, ["65535", "App UI", "1", "Tuner"]));
        } else if (frame.message.includes("readPlayNotifications")) {
          socket.write(encodeResponse(frame.listenerId, [JSON.stringify(playNotificationView())]));
        } else {
          socket.write(encodeResponse(frame.listenerId, ["2"]));
        }
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    received,
    address: () => server.address() as AddressInfo,
    close: async () => {
      server.close();
      await once(server, "close");
    },
  };
}

function playNotificationView() {
  const notification = {
    id: { owner: 0, id: 42, type: 20 },
    type: -123,
    typeName: "NOTIFICATION_CHOOSE_TOWN_PROJECT",
    groupType: null,
    player: 0,
    summary: "Choose Town Project",
    message: "Choose a town focus project",
    target: { owner: 0, id: 131073, type: 1 },
    location: null,
    canUserDismiss: false,
    expired: false,
    dismissed: false,
    isEndTurnBlocking: true,
    decision: {
      category: "town-focus",
      operationFamily: "city-command",
      operationType: "CHANGE_GROWTH_MODE",
      requiredInputs: [
        { name: "City", source: "notification target or selected city", required: true },
        { name: "Type", source: "live town focus option", required: true },
        { name: "ProjectType", source: "live town focus option", required: true },
      ],
      commonActions: [
        {
          label: "Set town focus",
          operationFamily: "city-command",
          operationType: "CHANGE_GROWTH_MODE",
          argsShape: "{ Type, ProjectType, City }",
          when: "when the selected focus should be applied",
        },
      ],
      confidence: "live-proof" as const,
      notes: [
        "Town focus is not city-operation BUILD; set the focus first, then close the review if the UI still requires it.",
      ],
    },
  };

  return {
    localPlayerId: 0,
    turn: { ok: true, value: 80 },
    turnDate: { ok: true, value: "2025 BCE" },
    hasSentTurnComplete: { ok: true, value: false },
    canEndTurn: { ok: true, value: false },
    blocker: { ok: true, value: -2026570723 },
    blockingNotificationId: { ok: true, value: { owner: 0, id: 42, type: 20 } },
    selectedUnitId: { ok: true, value: null },
    selectedCityId: { ok: true, value: { owner: 0, id: 131073, type: 1 } },
    firstReadyUnitId: { ok: true, value: null },
    notifications: [notification],
    decisions: [
      {
        ...notification.decision,
      },
    ],
    hud: {
      nextDecision: {
        notificationId: { owner: 0, id: 42, type: 20 },
        isEndTurnBlocking: true,
        typeName: "NOTIFICATION_CHOOSE_TOWN_PROJECT",
        summary: "Choose Town Project",
        message: "Choose a town focus project",
        target: { owner: 0, id: 131073, type: 1 },
        location: null,
        player: 0,
        category: "town-focus",
        operationFamily: "city-command",
        operationType: "CHANGE_GROWTH_MODE",
        requiredInputs: notification.decision.requiredInputs,
        commonActions: notification.decision.commonActions,
        notes: notification.decision.notes,
      },
      decisionQueue: [],
    },
    limits: {
      maxNotifications: 25,
      truncated: false,
    },
  };
}

function parseRequest(buffer: Buffer): {
  listenerId: number;
  message: string;
  bytesRead: number;
} | null {
  if (buffer.length < 8) return null;
  const messageLength = buffer.readUInt32LE(0);
  const bytesRead = 8 + messageLength;
  if (buffer.length < bytesRead) return null;
  return {
    listenerId: buffer.readUInt32LE(4),
    message: buffer.subarray(8, bytesRead).toString("utf8").replace(/\0$/, ""),
    bytesRead,
  };
}

function encodeResponse(listenerId: number, parts: string[]): Buffer {
  const messageBytes = Buffer.from(`${parts.join("\0")}\0`, "utf8");
  const frame = Buffer.alloc(8 + messageBytes.length);
  frame.writeUInt32LE(messageBytes.length, 0);
  frame.writeUInt32LE(listenerId, 4);
  messageBytes.copy(frame, 8);
  return frame;
}
