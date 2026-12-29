// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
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

afterEach(() => request.mockReset());
afterAll(() => vi.unstubAllGlobals());

it("uses the procedure query keys and keeps setup failures separate from cached choices", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  const catalog = {
    observedAt: "2026-06-26T11:00:00Z",
    roots: [],
    sourceFileCount: 0,
    leaders: [],
    civilizations: [],
    difficulties: [],
    gameSpeeds: [],
  };
  client.setQueryData(orpc.control.setupCatalog.queryOptions({ input: {} }).queryKey, {
    ok: true,
    catalog,
  });
  request.mockRejectedValueOnce(new Error("private-path-sentinel"));
  const { result, rerender, unmount } = renderHook(
    (enabled: boolean) => useSetupDataQueries(enabled),
    {
      initialProps: false,
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    }
  );
  expect(request).not.toHaveBeenCalled();
  rerender(true);
  await waitFor(() => expect(result.current.savedSetupConfigs.status).toBe("error"));
  expect(request).toHaveBeenCalledOnce();
  expect(request.mock.calls[0]?.[0].url).toContain("/rpc/control/savedConfigs");
  expect(result.current.savedSetupConfigs.error).toBe("Civ7 saved configurations unavailable");
  expect(result.current.setupCatalog).toEqual({
    status: "ok",
    catalog,
    updatedAt: catalog.observedAt,
  });
  unmount();
  client.clear();
});
