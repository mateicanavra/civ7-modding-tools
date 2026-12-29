import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import type { Civ7SetupCatalog } from "../../features/civ7Setup/api";
import type { Civ7SavedSetupConfigFile } from "../../features/civ7Setup/setupConfig";
import { orpc } from "../../lib/orpc";

export type SavedSetupConfigsView = {
  status: "idle" | "ok" | "error";
  configurations: ReadonlyArray<Civ7SavedSetupConfigFile>;
  updatedAt?: string;
  error?: string;
};

export type SetupCatalogView = {
  status: "idle" | "ok" | "error";
  catalog?: Civ7SetupCatalog;
  updatedAt?: string;
  error?: string;
};

/** Projects saved-config and setup-catalog queries into stable loading, error, and ready views. */
export function useSetupDataQueries(enabled: boolean): {
  savedSetupConfigs: SavedSetupConfigsView;
  setupCatalog: SetupCatalogView;
} {
  const savedConfigsQuery = useQuery(
    orpc.control.savedConfigs.queryOptions({ input: {}, enabled })
  );
  const setupCatalogQuery = useQuery(
    orpc.control.setupCatalog.queryOptions({ input: {}, enabled })
  );

  const savedSetupConfigs = useMemo<SavedSetupConfigsView>(() => {
    if (savedConfigsQuery.isError) {
      return {
        status: "error",
        configurations: [],
        error: "Civ7 saved configurations unavailable",
        updatedAt: new Date(savedConfigsQuery.errorUpdatedAt).toISOString(),
      };
    }
    const body = savedConfigsQuery.data;
    if (!body) {
      return { status: "idle", configurations: [] };
    }
    return {
      status: "ok",
      configurations: body.configurations,
      updatedAt: body.observedAt,
    };
  }, [savedConfigsQuery.data, savedConfigsQuery.errorUpdatedAt, savedConfigsQuery.isError]);

  const setupCatalog = useMemo<SetupCatalogView>(() => {
    if (setupCatalogQuery.isError) {
      return {
        status: "error",
        error: "Civ7 setup catalog unavailable",
        updatedAt: new Date(setupCatalogQuery.errorUpdatedAt).toISOString(),
      };
    }
    const body = setupCatalogQuery.data;
    if (!body) {
      return { status: "idle" };
    }
    const { catalog } = body;
    return {
      status: "ok",
      catalog,
      updatedAt: catalog.observedAt,
    };
  }, [setupCatalogQuery.data, setupCatalogQuery.errorUpdatedAt, setupCatalogQuery.isError]);

  return { savedSetupConfigs, setupCatalog };
}
