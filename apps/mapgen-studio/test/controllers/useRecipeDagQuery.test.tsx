// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterAll, afterEach, expect, it, vi } from "vitest";
import "./_setup";

// RPCLink captures fetch at construction. Exercise the real client, including query keys and signals.
const request = vi.hoisted(() => {
  const fetch = vi.fn<(req: Request) => Promise<Response>>();
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => fetch(new Request(url, init)));
  return fetch;
});

import { useRecipeDagQuery } from "@/features/recipeDag/useRecipeDagQuery";
import { orpc } from "@/lib/orpc";

afterEach(() => {
  request.mockReset();
});
afterAll(() => vi.unstubAllGlobals());

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = renderHook(({ recipeId, enabled }) => useRecipeDagQuery(recipeId, { enabled }), {
    initialProps: { recipeId: "standard", enabled: false },
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  return { client, ...view };
}

it("loads only when visible, aborts the old recipe, and shares the native query cache", async () => {
  request.mockImplementationOnce(
    (req) =>
      new Promise<Response>((_, reject) => {
        req.signal.addEventListener("abort", () => reject(req.signal.reason), { once: true });
      })
  );
  const { client, result, rerender } = mount();
  expect(result.current.status).toBe("idle");
  expect(request).not.toHaveBeenCalled();
  rerender({ recipeId: "standard", enabled: true });
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
  const req = request.mock.calls[0]?.[0];
  expect(req?.signal.aborted).toBe(false);
  const input = { recipeId: "selected" };
  const graph = {
    ...input,
    recipeKey: "selected",
    title: "Selected",
    stages: [],
    edges: [],
    diagnostics: [],
  };
  client.setQueryData(orpc.authoring.recipeDag.queryOptions({ input }).queryKey, graph);
  rerender({ ...input, enabled: true });
  await waitFor(() => expect(req?.signal.aborted).toBe(true));
  expect(result.current).toEqual({ status: "ready", dag: graph, error: null });
  expect(request).toHaveBeenCalledTimes(1);
});

it("keeps transport details out of the panel", async () => {
  request.mockRejectedValueOnce(new Error("private transport detail"));
  const { result, rerender } = mount();
  rerender({ recipeId: "standard", enabled: true });
  await waitFor(() => expect(result.current.status).toBe("error"));
  expect(result.current.error).toBe("Failed to load the recipe pipeline.");
});
