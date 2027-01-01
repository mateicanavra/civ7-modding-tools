import { type InspectionView, readLens, rise } from "@civ7/mapgen-cartography";
import { LAYOUT, RightDock } from "@civ7/mapgen-studio-ui";
import { useState } from "react";
import { AtlasCanvas } from "./AtlasCanvas";

function words(value: string) {
  return value.replaceAll("_", " ").replace(/^./, (a) => a.toUpperCase());
}

export function Explore({
  view,
  title,
  seed,
  dirty,
  grid,
  viewport,
  top,
  bottom,
}: {
  view: InspectionView;
  title: string;
  seed: string;
  dirty: boolean;
  grid: boolean;
  viewport: { width: number; height: number };
  top: number;
  bottom: number;
}) {
  const { grid: map, lenses, defaultLensId } = view;
  const [lensId, setLensId] = useState(defaultLensId);
  const [selected, select] = useState(-1);
  const lens =
    lenses.find(({ id }) => id === lensId) ?? lenses.find(({ id }) => id === defaultLensId);
  if (!lens) throw new Error("No default inspection lens");

  const tile = map.cells[selected];
  const left = LAYOUT.PANEL_WIDTH + 2 * LAYOUT.SPACING;
  const right = LAYOUT.EXPLORE_PANEL_WIDTH + 2 * LAYOUT.SPACING;
  const width = Math.max(
    1,
    Math.min(
      viewport.width - left - right,
      ((viewport.height - top - bottom - 96) * map.width) / (map.height * rise)
    )
  );

  return (
    <>
      <div
        className="absolute flex items-center justify-center"
        style={{ left, right, top: top + 48, bottom }}
      >
        <AtlasCanvas
          title={title}
          map={map}
          lens={lens}
          grid={grid}
          width={width}
          selected={selected}
          onSelect={select}
        />
      </div>
      <RightDock top={top} bottom={bottom}>
        <section
          aria-label={`Explore ${title}`}
          style={{ width: LAYOUT.EXPLORE_PANEL_WIDTH }}
          className="pointer-events-auto overflow-y-auto rounded-xl border bg-popover/95 text-data text-foreground shadow-lg backdrop-blur-sm"
        >
          <header className="border-b px-4 py-3">
            <h2 className="font-semibold text-sm">{title}</h2>
            <p className="mt-1 font-mono text-muted-foreground">
              {map.width} × {map.height} · Seed {seed}
            </p>
            {dirty && <p className="mt-2 font-medium">Previous preview · Run to refresh</p>}
          </header>
          <div className="space-y-3 p-3">
            <div role="group" aria-label="Map lens" className="grid grid-cols-3 gap-1">
              {lenses.map((option) => (
                <button
                  type="button"
                  key={option.id}
                  aria-pressed={lens.id === option.id}
                  className="rounded-md border py-2 text-[11px] font-medium hover:bg-muted aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                  onClick={() => setLensId(option.id)}
                >
                  {option.name}
                </button>
              ))}
            </div>
            <p className="text-muted-foreground">{lens.note}</p>
            <ul aria-label={lens.name + " legend"} className="grid grid-cols-2 gap-1.5">
              {lens.legend.map(([color, label]) => (
                <li key={label} className="flex items-center gap-1.5">
                  <span
                    className="size-2.5 shrink-0 rounded-sm ring-1 ring-border"
                    style={{ backgroundColor: color }}
                  />
                  {label}
                </li>
              ))}
            </ul>
          </div>
          <div aria-live="polite">
            {tile && (
              <div className="space-y-1 border-t px-4 py-3">
                <h3 className="font-mono font-medium">
                  Hex {selected % map.width}:{Math.floor(selected / map.width)} · #{selected}
                </h3>
                <p>
                  {words(tile.biome)} · {words(tile.ground)}
                </p>
                {tile.river !== undefined && (
                  <p>{["No river", "Minor river", "Navigable river"][tile.river]}</p>
                )}
                <p className="font-medium">{readLens(lens, selected)}</p>
                {lens.options.markers &&
                  lens.markerLabel &&
                  map.founders?.some(({ index }) => index === selected) && (
                    <p>{lens.markerLabel}</p>
                  )}
              </div>
            )}
          </div>
        </section>
      </RightDock>
    </>
  );
}
