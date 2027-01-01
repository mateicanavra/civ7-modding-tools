// @vitest-environment jsdom

import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { useRecipeDagQuery } from "@/features/recipeDag/useRecipeDagQuery";
import { getRecipeArtifacts } from "@/recipes/catalog";
import "./_setup";

// Registration objects are frozen. Isolate just the lazy import in this test.
vi.mock("@civ7/mapgen-catalog/editor", async (importOriginal) => {
  const { mapCatalog } = await importOriginal<typeof import("@civ7/mapgen-catalog/editor")>();
  const entry = { ...mapCatalog.get("standard") };
  return {
    mapCatalog: {
      ...mapCatalog,
      get: (id: string) => (id === entry.id ? entry : mapCatalog.get(id)),
    },
  };
});

const standard = getRecipeArtifacts("standard");

afterEach(() => {
  onlineManager.setOnline(true);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function mount() {
  const client = new QueryClient();
  return renderHook(({ recipeId, enabled }) => useRecipeDagQuery(recipeId, { enabled }), {
    initialProps: { recipeId: "standard", enabled: false },
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}

it("loads the shipped graph on first activation even offline and reuses it on return", async () => {
  const request = vi.fn();
  vi.stubGlobal("fetch", request);
  onlineManager.setOnline(false);
  const load = vi.spyOn(standard, "loadDag");
  const { result, rerender } = mount();
  expect(result.current.status).toBe("idle");
  expect(load).not.toHaveBeenCalled();
  rerender({ recipeId: standard.id, enabled: true });
  await waitFor(() => expect(result.current.status).toBe("ready"));
  const dag = result.current.dag;
  expect(dag?.recipeKey).toBe("mod-swooper-maps/standard");
  rerender({ recipeId: standard.id, enabled: false });
  rerender({ recipeId: standard.id, enabled: true });
  expect(result.current.dag).toBe(dag);
  expect(load).toHaveBeenCalledOnce();
  expect(request).not.toHaveBeenCalled();
});

it("never shows a late graph for a different or unregistered recipe", async () => {
  const dag = await standard.loadDag();
  let complete!: () => void;
  const pending = new Promise<typeof dag>((resolve) => {
    complete = () => resolve(dag);
  });
  const load = vi.spyOn(standard, "loadDag").mockReturnValueOnce(pending);
  const { result, rerender } = mount();
  rerender({ recipeId: standard.id, enabled: true });
  expect(result.current.status).toBe("loading");
  rerender({ recipeId: "../injected", enabled: true });
  await waitFor(() => expect(result.current.status).toBe("error"));
  await act(async () => complete());
  expect(result.current.dag).toBeNull();
  expect(result.current.status).toBe("error");
  expect(load).toHaveBeenCalledOnce();
});

it.each(["missing", "recipeKey", "recipeId", "namespace"])(
  "refuses a %s failure without showing private import details or another graph",
  async (failure) => {
    const dag = await standard.loadDag();
    const load = vi.spyOn(standard, "loadDag");
    if (failure === "missing") load.mockRejectedValue(new Error("private chunk location"));
    else load.mockResolvedValue({ ...dag, [failure]: "different" });
    const { result, rerender } = mount();
    rerender({ recipeId: standard.id, enabled: true });
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.dag).toBeNull();
    expect(result.current.error).toBe("No matching pipeline is available for this recipe.");
    expect(load).toHaveBeenCalledOnce();
  }
);
