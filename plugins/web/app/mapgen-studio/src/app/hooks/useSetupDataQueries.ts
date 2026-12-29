import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef } from "react";
import type { Civ7SetupCatalog } from "../../features/civ7Setup/api";
import type { Civ7SavedSetupConfigFile } from "../../features/civ7Setup/setupConfig";
import { orpc } from "../../lib/orpc";
import { type StudioDaemonIdentity, sameStudioDaemonIdentity } from "../studioEventRecovery";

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
  recoverSetupData(daemon: StudioDaemonIdentity): void;
} {
  const client = useQueryClient();
  const lastDaemon = useRef<StudioDaemonIdentity | null>(null);
  const savedConfigsQuery = useQuery(
    orpc.control.savedConfigs.queryOptions({ input: {}, enabled })
  );
  const setupCatalogQuery = useQuery(
    orpc.control.setupCatalog.queryOptions({ input: {}, enabled })
  );

  // A late hello can follow exhausted startup retries. Only a replacement daemon
  // invalidates healthy choices and outstanding reads from the previous instance.
  const recoverSetupData = useCallback(
    (daemon: StudioDaemonIdentity) => {
      if (!enabled) return;
      const replaced = lastDaemon.current && !sameStudioDaemonIdentity(lastDaemon.current, daemon);
      lastDaemon.current = daemon;
      for (const queryKey of [
        orpc.control.savedConfigs.queryKey({ input: {} }),
        orpc.control.setupCatalog.queryKey({ input: {} }),
      ]) {
        const filter = { queryKey, exact: true };
        if (replaced) {
          void client.resetQueries(filter);
        } else {
          void client.refetchQueries({
            ...filter,
            type: "active",
            predicate: ({ state }) => state.status === "error" && state.fetchStatus === "idle",
          });
        }
      }
    },
    [client, enabled]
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

  return { savedSetupConfigs, setupCatalog, recoverSetupData };
}
