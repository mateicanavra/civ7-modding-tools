import { GitCompareArrows } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../ui/dialog.js";
import { IconButton } from "../ui/icon-button.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip.js";

type Edit = { path: string; before: string; after: string };
type Reach = { step: string; outputs: string[] };

export type PreviewImpact = {
  mapSeed: number;
  gameSeed: number;
  tiles: number;
  generation: number;
  selection?: { label: string; index: number };
  controls: { label: string; value: string; readers: string[]; reach: Reach[] }[];
  comparison?: {
    generation: number;
    selection?: { label: string; index: number };
    edits: Edit[];
    inputs: { step: string; edits: Edit[]; resolved: string }[];
    reach: Reach[];
    fields: { id: string; label: string; changed: number | null }[];
  };
};

function Edits({ edits }: { edits: Edit[] }) {
  return (
    <dl className="divide-y divide-border">
      {edits.map(({ path, before, after }) => (
        <div key={path} className="flex flex-wrap items-baseline justify-between gap-x-4 py-1">
          <dt className="min-w-0">{path}</dt>
          <dd className="font-mono tabular-nums">
            <span className="text-muted-foreground">{before}</span> &rarr; {after}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function ReachList({ reach }: { reach: Reach[] }) {
  return (
    <ul>
      {reach.map(({ step, outputs }) => (
        <li key={step}>
          {step}
          {outputs.length ? (
            <span className="text-muted-foreground"> &rarr; {outputs.join(", ")}</span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function Measurements({
  report,
  comparison,
}: {
  report: PreviewImpact;
  comparison: NonNullable<PreviewImpact["comparison"]>;
}) {
  const previous = comparison.selection;
  const current = report.selection;
  const selectedBoth = previous && current && previous.label === current.label;
  const same = selectedBoth && previous.index === current.index;
  const changed = comparison.fields.filter((f) => f.changed !== null && f.changed > 0);
  const unchanged = comparison.fields.filter((f) => f.changed === 0);
  const missing = comparison.fields.filter((f) => f.changed === null);
  return (
    <>
      {(previous || current) && (
        <p className="font-medium">
          {selectedBoth
            ? same
              ? `${current.label} ${current.index} retained`
              : `${current.label} ${previous.index} → ${current.index}. Counts compare different candidates.`
            : "Candidate comparison unavailable"}
        </p>
      )}
      <section className="space-y-1">
        <h3 className="font-semibold">Edited settings</h3>
        {comparison.edits.length ? <Edits edits={comparison.edits} /> : <p>No settings changed</p>}
        {comparison.edits.length > 1 && (
          <p className="text-muted-foreground">Combined result of all edits</p>
        )}
      </section>
      <section className="space-y-1">
        <h3 className="font-semibold">Changed step inputs</h3>
        {comparison.inputs.length === 0 ? (
          <p>None</p>
        ) : (
          comparison.inputs.map(({ step, edits, resolved }) => (
            <div key={step}>
              <details>
                <summary className="cursor-pointer text-muted-foreground">{step}</summary>
                <pre className="my-1 whitespace-pre-wrap rounded-sm bg-muted p-2">{resolved}</pre>
              </details>
              <Edits edits={edits} />
            </div>
          ))
        )}
        {comparison.reach.length > 0 && (
          <details>
            <summary className="cursor-pointer py-1 text-muted-foreground">
              Possible effects via artifacts ({comparison.reach.length} steps)
            </summary>
            <ReachList reach={comparison.reach} />
          </details>
        )}
      </section>
      <section className="space-y-2">
        <h3 className="font-semibold">Changed tiles by preview layer</h3>
        {changed.length > 0 && (
          <ul className="space-y-1">
            {changed.map(({ id, label, changed: count }) => (
              <li
                className="grid grid-cols-[minmax(0,1fr)_5rem_3rem] items-center gap-x-2"
                key={id}
              >
                <span>{label}</span>
                <span className="bg-muted h-1.5 rounded-sm overflow-hidden" aria-hidden="true">
                  <span
                    className="block bg-primary min-w-px h-full"
                    style={{ width: `${(100 * (count ?? 0)) / report.tiles}%` }}
                  />
                </span>
                <span className="text-right tabular-nums">{count?.toLocaleString()}</span>
              </li>
            ))}
          </ul>
        )}
        {changed.length === 0 && (
          <p>
            {unchanged.length ? "No differences on compared layers" : "No comparable tile layers"}
          </p>
        )}
        {unchanged.length > 0 && (
          <details open={unchanged.length <= 14}>
            <summary className="cursor-pointer">Unchanged ({unchanged.length})</summary>
            <p className="text-muted-foreground">{unchanged.map((f) => f.label).join(", ")}</p>
          </details>
        )}
        {missing.length > 0 && <p>Unavailable: {missing.map((f) => f.label).join(", ")}</p>}
      </section>
    </>
  );
}

/** Read-only evidence from the current completed preview, separate from unsaved edits. */
export function PreviewImpactDialog({ report }: { report: PreviewImpact }) {
  const { comparison, selection } = report;
  return (
    <Dialog>
      <Tooltip>
        <TooltipTrigger asChild>
          <DialogTrigger asChild>
            <IconButton aria-label="Inspect preview changes">
              <GitCompareArrows className="size-3.5" aria-hidden="true" />
            </IconButton>
          </DialogTrigger>
        </TooltipTrigger>
        <TooltipContent>Inspect preview changes</TooltipContent>
      </Tooltip>
      <DialogContent className="w-[calc(100%-2rem)] max-h-[86dvh] grid-rows-[auto_minmax(0,1fr)]">
        <DialogHeader className="pr-5">
          <DialogTitle>
            {comparison
              ? `Preview ${comparison.generation} → ${report.generation}`
              : `Preview ${report.generation} · Baseline`}
          </DialogTitle>
          <DialogDescription>
            Map {report.mapSeed} · Game {report.gameSeed} · {report.tiles.toLocaleString()} tiles
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 overflow-y-auto text-data [overflow-wrap:anywhere]">
          {comparison ? (
            <Measurements report={report} comparison={comparison} />
          ) : (
            <p>
              {selection && `${selection.label} ${selection.index}. `}No previous preview with this
              setup.
            </p>
          )}
          {report.controls.length > 0 && (
            <section className="border-t border-border pt-3">
              <h3 className="font-semibold">Control dependencies</h3>
              {report.controls.map((control) => (
                <details key={control.label} className="pt-1.5">
                  <summary className="cursor-pointer">
                    {control.label} · {control.value}
                  </summary>
                  <div className="pl-3 pt-1">
                    <p>Direct inputs: {control.readers.join(", ")}</p>
                    <p className="mt-1 text-muted-foreground">Possible effects via artifacts</p>
                    <ReachList reach={control.reach} />
                  </div>
                </details>
              ))}
            </section>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
