import { expect, test, vi } from "vitest";
import current from "../../../../src/commands/game/operations/current";
import { run } from "../../../run";

test("a lost operations response does not trigger another read or any write", async () => {
  const read = vi.fn(async () => {
    throw new Error("Connection lost");
  });
  const command = current(async () => ({ operations: { current: read } }));
  await expect(run(command, ["--json"])).resolves.toMatchObject({
    ok: false,
    error: expect.stringContaining("Local API"),
  });
  expect(read).toHaveBeenCalledTimes(1);
  expect(read).toHaveBeenCalledWith({});
});

test("the operations read cannot select another actor", async () => {
  const connect = vi.fn(() => {
    throw new Error("Should not connect");
  });
  await expect(run(current(connect), ["--actor", "someone"])).rejects.toThrow();
  expect(connect).not.toHaveBeenCalled();
});
