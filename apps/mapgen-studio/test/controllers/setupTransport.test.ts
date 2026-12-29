// @vitest-environment jsdom

import { afterAll, afterEach, expect, it, vi } from "vitest";

const request = vi.hoisted(() => {
  const fetch = vi.fn<(request: Request) => Promise<Response>>();
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => fetch(new Request(url, init)));
  return fetch;
});

import { fetchCiv7SetupConfig } from "@/features/civ7Setup/api";

afterEach(() => request.mockReset());
afterAll(() => vi.unstubAllGlobals());

it("keeps provider text and diagnostic details out of the setup error", async () => {
  const observedAt = "2026-12-27T00:00:00.000Z";
  request.mockResolvedValueOnce(
    Response.json(
      {
        json: {
          defined: true,
          code: "SETUP_CONFIG_UNAVAILABLE",
          message: "provider path",
          data: { observedAt, details: "private" },
        },
      },
      { status: 503 }
    )
  );
  expect(await fetchCiv7SetupConfig()).toEqual({
    ok: false,
    error: "Civ7 setup config unavailable",
    observedAt: undefined,
  });
});

it("does not trust timestamps on an undeclared failure", async () => {
  request.mockResolvedValueOnce(
    Response.json(
      {
        json: {
          defined: false,
          code: "SERVICE_UNAVAILABLE",
          message: "private",
          data: { observedAt: "2026-12-27T00:00:00.000Z" },
        },
      },
      { status: 503 }
    )
  );
  expect(await fetchCiv7SetupConfig()).toStrictEqual({
    ok: false,
    error: "Civ7 setup config unavailable",
    observedAt: undefined,
  });
});
