import type { MapConfigEnvelope } from "@civ7/mapgen-config";
import type { RecipePanelProps } from "@civ7/mapgen-studio-ui";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  admitCanonicalConfig,
  hasRecipePlaceholder,
} from "../../features/configAuthoring/canonicalConfig";
import { orpcClient } from "../../lib/orpc";
import { type AuthoringState, useAuthoringStore } from "../../stores/authoringStore";

type Picker = RecipePanelProps["mapPicker"];
type Selection = { source: "Bundled" | "Project"; map: MapConfigEnvelope };
type Snapshot = { maps: MapConfigEnvelope[]; incomplete: boolean };
type View =
  | { kind: "choose"; project: "idle" | "loading" | "error" | Snapshot }
  | ({ kind: "confirm" } & Selection);

/** Open the exact bundled or project copy the author confirmed, without resolving its name or ID again. */
export function useMapPicker(
  draft: MapConfigEnvelope,
  bundled: readonly MapConfigEnvelope[],
  install: AuthoringState["installCanonicalConfig"]
) {
  const [view, setView] = useState<View | null>(null);
  const active = useRef<View | null>(null);
  const request = useRef<AbortController | null>(null);
  const change = useCallback((next: View | null) => {
    request.current?.abort();
    request.current = null;
    active.current = next;
    setView(next);
  }, []);

  // Invalidate synchronously, including an edit or same-ID replacement before React renders.
  useEffect(() => {
    const unsubscribe = useAuthoringStore.subscribe((next, previous) => {
      if (
        active.current &&
        (next.authoringRevision !== previous.authoringRevision ||
          next.documentGeneration !== previous.documentGeneration)
      )
        change(null);
    });
    return () => {
      unsubscribe();
      active.current = null;
      request.current?.abort();
    };
  }, [change]);

  const invalidateProjectMaps = useCallback(() => {
    const current = active.current;
    if (current?.kind === "confirm" && current.source === "Project") change(null);
    if (
      current?.kind === "choose" &&
      (current.project === "loading" || typeof current.project === "object")
    )
      change({ kind: "choose", project: "error" });
  }, [change]);

  async function readProject() {
    if (view !== active.current || view?.kind !== "choose") return;
    const loading = { kind: "choose", project: "loading" } as const;
    change(loading);
    const controller = new AbortController();
    request.current = controller;
    try {
      const response = await orpcClient.authoring.mapConfigs({}, { signal: controller.signal });
      if (active.current !== loading) return;
      const maps: MapConfigEnvelope[] = [];
      const ids = new Set<string>();
      for (const value of response.configs) {
        const map = admitCanonicalConfig(value);
        if (!map) continue;
        const key = JSON.stringify([map.recipe, map.id]);
        if (ids.has(key)) throw new Error("Duplicate project map");
        ids.add(key);
        maps.push(map);
      }
      change({
        kind: "choose",
        project: {
          maps,
          incomplete: response.incomplete || maps.length !== response.configs.length,
        },
      });
    } catch {
      if (active.current === loading) change({ kind: "choose", project: "error" });
    }
  }

  function choices(source: Selection["source"], maps: readonly MapConfigEnvelope[]) {
    return maps.map((map) => ({
      ...(source === "Project" ? { recipe: map.recipe } : {}),
      id: map.id,
      name: map.name,
      description: map.description,
      select() {
        if (view === active.current) change({ kind: "confirm", source, map });
      },
    }));
  }

  const mapPicker: Picker = {
    draft,
    onOpenChange(open) {
      change(open ? { kind: "choose", project: "idle" } : null);
    },
    dialog:
      view === null
        ? null
        : view.kind === "choose"
          ? {
              kind: "choose",
              bundled: choices("Bundled", bundled),
              project:
                typeof view.project === "string"
                  ? view.project
                  : {
                      maps: choices("Project", view.project.maps),
                      incomplete: view.project.incomplete,
                    },
              readProject,
            }
          : {
              kind: "confirm",
              source: view.source,
              selected: view.map,
              confirm() {
                if (active.current !== view) return;
                change(null);
                if (view.source === "Project") install(view.map, view.map);
                else if (hasRecipePlaceholder(view.map)) install(view.map, "unnamed");
                else install(view.map);
              },
            },
  };
  const confirmRecipe = useCallback(
    (map: MapConfigEnvelope) => {
      change({ kind: "confirm", source: "Bundled", map });
    },
    [change]
  );
  return { mapPicker, invalidateProjectMaps, confirmRecipe };
}
