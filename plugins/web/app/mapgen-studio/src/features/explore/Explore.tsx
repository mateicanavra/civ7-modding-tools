import { type InspectionView, readLens } from "@civ7/mapgen-cartography";
import {
  ChangeToggle,
  LAYOUT,
  OptionSelect,
  PreviewComparison,
  RightDock,
} from "@civ7/mapgen-studio-ui";
import { useMemo, useState } from "react";
import type { SpatialComparison } from "../browserRunner/previewImpact";
import type { UseBrowserRunnerResult } from "../browserRunner/useBrowserRunner";
import { AtlasCanvas } from "./AtlasCanvas";
import { changeOverlay, transition } from "./changes";

function words(value: string) {
  return value.replaceAll("_", " ").replace(/^./, (a) => a.toUpperCase());
}

export function Explore({
  view,
  comparison,
  generation,
  baselines,
  title,
  seed,
  dirty,
  grid,
  viewport,
  top,
  bottom,
}: {
  view: InspectionView;
  comparison?: SpatialComparison;
  generation?: number;
  baselines?: UseBrowserRunnerResult["baselines"];
  title: string;
  seed: string;
  dirty: boolean;
  grid: boolean;
  viewport: { width: number; height: number };
  top: number;
  bottom: number;
}) {
  const pins = dirty ? undefined : baselines;
  const other = pins?.reference?.grid;
  const reference =
    other &&
    other.width === view.grid.width &&
    other.height === view.grid.height &&
    other.wrap === view.grid.wrap
      ? pins?.reference
      : undefined;
  const baseline = pins?.pins.find((pin) => pin.generation === pins.selected);
  const pair =
    reference && comparison?.generation === baseline?.generation ? comparison : undefined;
  const [showing, setShowing] = useState<"draft" | "pinned">("draft");
  const [highlight, setHighlight] = useState(true);
  const [lensId, setLensId] = useState(view.defaultLensId);
  const [selected, select] = useState(-1);
  const field =
    pair?.fields.find((option) => option.id === pins?.fieldId) ??
    pair?.fields.find((option) => option.changed > 0) ??
    pair?.fields[0];
  const side = reference ? showing : "draft";
  const snapshot = side === "pinned" && reference ? reference : view;
  const { grid: map, lenses, defaultLensId } = snapshot;
  const overlay = useMemo(
    () => (highlight && field ? changeOverlay(field) : undefined),
    [highlight, field]
  );
  const lens =
    lenses.find(({ id }) => id === lensId) ?? lenses.find(({ id }) => id === defaultLensId);
  if (!lens) throw new Error("No default inspection lens");
  const prior = reference?.selection;
  const selection = view.selection;
  const tile = map.cells[selected];
  const legend = overlay?.legend ?? lens.legend;
  const pinned = pins?.pins.some((pin) => pin.generation === generation);

  return (
    <>
      <AtlasCanvas
        title={title}
        map={map}
        lens={lens}
        grid={grid}
        width={viewport.width}
        height={viewport.height}
        bottom={bottom}
        overlay={overlay}
        selected={selected}
        onSelect={select}
      />
      <RightDock top={top} bottom={bottom}>
        <section
          aria-label={`Explore ${title}`}
          style={{ width: LAYOUT.EXPLORE_PANEL_WIDTH }}
          className="pointer-events-auto overflow-y-auto rounded-lg border bg-popover text-data text-foreground shadow-lg"
        >
          <header className="space-y-2 p-3">
            <PreviewComparison
              name={baselines?.name || title}
              seed={seed}
              pinned={
                reference && baseline
                  ? { name: baseline.name, seed: String(baseline.seed) }
                  : undefined
              }
              showing={side}
              onShow={setShowing}
              onPin={
                side === "draft" && !pinned && (!baseline || reference) ? pins?.pin : undefined
              }
              full={pins?.atLimit}
              onUnpin={baseline && (side === "pinned" || !reference) ? pins?.remove : undefined}
              picker={
                pins && baseline && pins.pins.length > 1
                  ? {
                      selected: String(baseline.generation),
                      choose: (id) => pins.choose(Number(id)),
                      options: pins.pins.map((pin) => ({
                        id: String(pin.generation),
                        label: `Seed ${pin.seed} · Run ${pin.generation}`,
                      })),
                    }
                  : undefined
              }
            />
            {dirty && <p className="font-medium">Previous preview · Run to refresh</p>}
            {baseline && !other && <p>Pinned for comparison</p>}
            {other && !reference && <p>Different map grids</p>}
            {reference && !pair && String(baseline?.seed) === seed && <p>Visual comparison only</p>}
            {pair && <SettingChanges edits={pair.edits} />}
            {pair &&
              prior &&
              selection &&
              prior.label === selection.label &&
              prior.index !== selection.index && (
                <p className="font-medium">{selection.label} changed</p>
              )}
          </header>
          <div className="space-y-2 border-t p-3">
            {lenses.length > 1 ? (
              <OptionSelect
                ariaLabel="Map layer"
                value={lens.id}
                onValueChange={setLensId}
                options={lenses.map(({ id, name }) => ({ value: id, label: name }))}
              />
            ) : (
              <h3 className="font-medium">{lens.name}</h3>
            )}
            {!pair && lens.note && <p className="text-muted-foreground">{lens.note}</p>}
            {field && pins && pair && (
              <>
                <ChangeToggle checked={highlight} onCheckedChange={setHighlight} />
                {overlay && (
                  <OptionSelect
                    ariaLabel="Compare field"
                    value={field.id}
                    onValueChange={pins.chooseField}
                    options={pair.fields.map(({ id, label, changed }) => ({
                      value: id,
                      label: `${label} · ${changed.toLocaleString()} ${changed === 1 ? "hex" : "hexes"}`,
                    }))}
                  />
                )}
              </>
            )}
          </div>
          {overlay && <Legend name={field?.label} items={legend} />}
          <div aria-live="polite">
            {tile && (
              <div className="space-y-1 border-t px-3 py-2">
                <h3 className="font-mono text-muted-foreground">
                  Hex {selected % map.width}:{Math.floor(selected / map.width)} · #{selected}
                </h3>
                {overlay && field && (
                  <p className="break-words font-medium">
                    {field.label}: {transition(field, selected)}
                  </p>
                )}
                <p>
                  {words(tile.biome)} · {words(tile.ground)}
                  {tile.river !== undefined &&
                    ` · ${["No river", "Minor river", "Navigable river"][tile.river]}`}
                </p>
                <p className="break-words font-medium">{readLens(lens, selected)}</p>
                {lens.options.markers &&
                  lens.markerLabel &&
                  map.founders?.some(({ index }) => index === selected) && (
                    <p>{lens.markerLabel}</p>
                  )}
              </div>
            )}
          </div>
          {!overlay && <Legend name={lens.name} items={legend} />}
        </section>
      </RightDock>
    </>
  );
}

function SettingChanges({ edits }: { edits: SpatialComparison["edits"] }) {
  if (!edits.length) return null;
  const list = edits.map(({ path, before, after }) => (
    <p key={path} className="flex flex-wrap justify-between gap-x-1 [overflow-wrap:anywhere]">
      <span className="text-muted-foreground">{path}</span>
      <span className="font-medium tabular-nums">
        {before} → {after}
      </span>
    </p>
  ));
  if (edits.length === 1) return list;
  return (
    <details>
      <summary className="cursor-pointer">{edits.length} settings changed</summary>
      {list}
    </details>
  );
}

function Legend({
  name,
  items,
}: {
  name?: string;
  items: InspectionView["lenses"][number]["legend"];
}) {
  if (!items.length) return null;
  return (
    <ul aria-label={name + " legend"} className="grid grid-cols-2 gap-1.5 border-t p-3">
      {items.map(([color, label]) => (
        <li key={label} className="flex min-w-0 items-center gap-1.5 [overflow-wrap:anywhere]">
          <span
            className="size-2.5 shrink-0 rounded-sm ring-1 ring-border"
            style={{ backgroundColor: color }}
          />
          {label}
        </li>
      ))}
    </ul>
  );
}
