// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterAll, afterEach, expect, it, vi } from "vitest";
import "./_setup";

const request = vi.hoisted(() => {
  const fetch = vi.fn<(request: Request) => Promise<Response>>();
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => fetch(new Request(url, init)));
  return fetch;
});

import { useSetupDataQueries } from "@/app/hooks/useSetupDataQueries";
import { orpc } from "@/lib/orpc";
import { createQueryClient } from "@/lib/query";

afterEach(() => request.mockReset());
afterAll(() => vi.unstubAllGlobals());

const daemon = { serverInstanceId: "studio", serverStartedAt: "first" };
const catalog = {
  observedAt: "2026-06-26T11:00:00Z",
  roots: [],
  sourceFileCount: 0,
  leaders: [],
  civilizations: [],
  difficulties: [],
  gameSpeeds: [],
};

it("uses the procedure query keys and keeps setup failures separate from cached choices", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  client.setQueryData(orpc.control.setupCatalog.queryOptions({ input: {} }).queryKey, {
    ok: true,
    catalog,
  });
  request.mockRejectedValue(new Error("private-path-sentinel"));
  const { result, rerender, unmount } = renderHook(
    (enabled: boolean) => useSetupDataQueries(enabled),
    {
      initialProps: false,
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    }
  );
  act(() => result.current.recoverSetupData(daemon));
  expect(request).not.toHaveBeenCalled();
  rerender(true);
  await waitFor(() => expect(result.current.savedSetupConfigs.status).toBe("error"));
  expect(request).toHaveBeenCalledOnce();
  expect(request.mock.calls[0]?.[0].url).toContain("/rpc/control/savedConfigs");
  // A second hello during the recovery read must not start another request.
  act(() => {
    result.current.recoverSetupData(daemon);
    result.current.recoverSetupData(daemon);
  });
  await waitFor(() => expect(client.isFetching()).toBe(0));
  rerender(true);
  expect(request).toHaveBeenCalledTimes(2);
  expect(result.current.savedSetupConfigs.error).toBe("Civ7 saved configurations unavailable");
  expect(result.current.setupCatalog).toEqual({
    status: "ok",
    catalog,
    updatedAt: catalog.observedAt,
  });
  unmount();
  client.clear();
});

it.each([
  { saved: "ok", setup: "ok" },
  { saved: "error", setup: "ok" },
  { saved: "ok", setup: "error" },
  { saved: "error", setup: "error" },
])(
  "recovers only exhausted reads on hello (saved $saved, catalog $setup)",
  async ({ saved, setup }) => {
    const client = createQueryClient();
    client.setDefaultOptions({ queries: { ...client.getDefaultOptions().queries, retryDelay: 0 } });
    let ready = false;
    let replacement = false;
    const reads = { saved: 0, setup: 0 };
    request.mockImplementation(async (req) => {
      const path = new URL(req.url).pathname;
      const isSaved = path === "/rpc/control/savedConfigs";
      if (!isSaved && path !== "/rpc/control/setupCatalog")
        throw new Error("Unexpected setup read");
      reads[isSaved ? "saved" : "setup"]++;
      if (!ready && (isSaved ? saved : setup) === "error")
        return new Response(null, { status: 503 });
      const displayName = replacement ? "Replacement" : "Delta Trial";
      const observedAt = replacement ? "2026-06-26T11:01:00Z" : catalog.observedAt;
      return Response.json({
        json: isSaved
          ? { ok: true, configurations: [{ id: "delta", displayName }], observedAt }
          : { ok: true, catalog: { ...catalog, observedAt } },
      });
    });
    const { result, unmount } = renderHook(() => useSetupDataQueries(true), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    const recover = result.current.recoverSetupData;
    await waitFor(() => {
      expect(result.current.savedSetupConfigs.status).toBe(saved);
      expect(result.current.setupCatalog.status).toBe(setup);
    });
    expect(reads).toEqual({ saved: saved === "error" ? 2 : 1, setup: setup === "error" ? 2 : 1 });
    ready = true;
    act(() => recover(daemon));
    const expectChoices = (displayName: string, observedAt: string) => {
      expect(result.current.savedSetupConfigs.configurations).toMatchObject([{ displayName }]);
      expect(result.current.setupCatalog.updatedAt).toBe(observedAt);
    };
    await waitFor(() => expectChoices("Delta Trial", catalog.observedAt));
    expect(result.current.recoverSetupData).toBe(recover);
    await act(async () => recover(daemon));
    expect(reads).toEqual({ saved: saved === "error" ? 3 : 1, setup: setup === "error" ? 3 : 1 });

    replacement = true;
    act(() => recover({ ...daemon, serverStartedAt: "second" }));
    await waitFor(() => expectChoices("Replacement", "2026-06-26T11:01:00Z"));
    expect(reads).toEqual({ saved: saved === "error" ? 4 : 2, setup: setup === "error" ? 4 : 2 });
    unmount();
    client.clear();
  }
);
