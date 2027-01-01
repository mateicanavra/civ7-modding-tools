import { Effect } from "effect";
import { expect, test } from "vitest";
import { localApiSettings, localConnection } from "../src/runtime/adapters/local-api.js";
import { tunerConfig } from "../src/runtime/adapters/tuner.js";

test("local API sends a bearer token only to an explicit loopback RPC endpoint", () => {
  const env = { CIV7_LOCAL_API_TOKEN: "fixture" };
  expect(localApiSettings(env)).toEqual({
    url: "http://127.0.0.1:5174/rpc",
    headers: { Authorization: "Bearer fixture" },
  });
  const alternate = "http://[::1]:1234/rpc";
  expect(localApiSettings({ ...env, CIV7_LOCAL_API_URL: alternate }).url).toBe(alternate);
});
test.each(["", "   ", "a\nb"])("shared operation refuses blank or invalid token", (token) => {
  expect(() => localApiSettings({ CIV7_LOCAL_API_TOKEN: token })).toThrow(/CIV7_LOCAL_API_TOKEN/);
});
test.each([
  "",
  "/rpc",
  "http://example.invalid/rpc",
  "http://127.0.0.1@other.invalid/rpc",
  "file://localhost/rpc",
  "http://localhost/",
  "http://localhost/rpc?trace",
  "http://localhost/rpc#admin",
  "https://secret@localhost/rpc",
])("invalid Local API URL never includes credentials in errors", (url) => {
  expect(() =>
    localApiSettings({ CIV7_LOCAL_API_URL: url, CIV7_LOCAL_API_TOKEN: "fixture" })
  ).toThrow("CIV7_LOCAL_API_URL must be an absolute loopback URL ending in /rpc.");
});
test("Tuner selection freezes the chosen port, using loopback only", async () => {
  const env = { CIV7_TUNER_PORT: "4444" };
  const config = tunerConfig(env);
  env.CIV7_TUNER_PORT = "4445";
  expect(config.options).toEqual({ env: {}, port: 4444 });
  expect(await Effect.runPromise(config.endpoint())).toEqual({ host: "127.0.0.1", port: 4444 });
});
test.each([
  { CIV7_TUNER_PORT: "0" },
  { CIV7_TUNER_PORT: "65536" },
  { CIV7_TUNER_PORT: "" },
  { CIV7_TUNER_PORT: "43e2" },
  { CIV7_TUNER_PORT: " 4318" },
  { CIV7_TUNER_HOST: "example.invalid" },
  { CIV7_TUNER_HOSTS: "127.0.0.2,127.0.0.1" },
])("never falls back to another game endpoint", async (env) => {
  await expect(Effect.runPromise(tunerConfig(env).endpoint())).rejects.toThrow(/CIV7_TUNER_PORT/);
});

test("an explicit Local API endpoint never borrows a Studio credential", async () => {
  await expect(
    localConnection({ CIV7_LOCAL_API_URL: "http://127.0.0.1:38123/rpc" })
  ).rejects.toThrow("CIV7_LOCAL_API_TOKEN");
  const env = { CIV7_LOCAL_API_TOKEN: "fixture", CIV7_TUNER_PORT: "invalid" };
  expect(await localConnection(env)).toEqual(localApiSettings(env));
});
