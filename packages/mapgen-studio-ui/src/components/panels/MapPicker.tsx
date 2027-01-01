import { ChevronDown } from "lucide-react";
import { Button } from "../ui/button.js";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../ui/dialog.js";

type MapLabel = Readonly<{ name: string; id: string; recipe?: string; description?: string }>;
type Choice = MapLabel & { select(): void };

export type MapPickerProps = {
  draft: MapLabel;
  allowProjectMaps?: boolean;
  onOpenChange(open: boolean): void;
  dialog:
    | null
    | {
        kind: "choose";
        bundled: readonly Choice[];
        project: "idle" | "loading" | "error" | { maps: readonly Choice[]; incomplete: boolean };
        readProject(): Promise<void>;
      }
    | {
        kind: "confirm";
        source: "Bundled" | "Project";
        selected: MapLabel;
        confirm(): void;
      };
};

function Choices({
  title,
  maps,
  incomplete,
}: {
  title: string;
  maps: readonly Choice[];
  incomplete?: boolean;
}) {
  return (
    <section aria-label={title} className="grid gap-1.5">
      <h3 className="text-label font-medium uppercase tracking-wider text-muted-foreground">
        {title}
      </h3>
      {incomplete && (
        <p role="status">Some project maps could not be loaded. Only available maps are shown.</p>
      )}
      {!incomplete && maps.length === 0 && <p role="status">No maps found in this project.</p>}
      {maps.map(({ name, id, recipe, description, select }) => (
        <Button
          key={JSON.stringify([recipe, id])}
          variant="outline"
          aria-label={`${name} (${id})${recipe ? ` · ${recipe}` : ""}`}
          aria-description={description}
          onClick={select}
          className="grid h-auto justify-stretch gap-0.5 whitespace-normal px-3 py-2 text-left [overflow-wrap:anywhere]"
        >
          <span>{name}</span>
          <span className="font-mono text-muted-foreground">
            {id}
            {recipe && ` · ${recipe}`}
          </span>
          {description && <span className="text-muted-foreground">{description}</span>}
        </Button>
      ))}
    </section>
  );
}

export function MapPicker({
  draft,
  dialog,
  onOpenChange,
  allowProjectMaps = true,
}: MapPickerProps) {
  return (
    <Dialog open={dialog !== null} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          aria-label={`Open map: ${draft.name}`}
          aria-description={draft.id}
          title={`${draft.name} (${draft.id})`}
          className="min-w-0 flex-1 justify-between"
        >
          <span className="truncate">{draft.name}</span>
          <ChevronDown aria-hidden="true" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto text-data [overflow-wrap:anywhere]">
        <DialogHeader>
          <DialogTitle>Open a map</DialogTitle>
          <DialogDescription>
            Current draft · {draft.name} ({draft.id})
          </DialogDescription>
        </DialogHeader>
        {dialog?.kind === "choose" && (
          <>
            {allowProjectMaps && (
              <>
                <Button
                  variant="outline"
                  onClick={dialog.readProject}
                  disabled={dialog.project === "loading"}
                >
                  Open project maps
                </Button>
                {dialog.project === "loading" && <p role="status">Reading project maps…</p>}
                {dialog.project === "error" && (
                  <p role="alert">
                    Could not load project maps. Check the Studio connection or choose a bundled
                    map.
                  </p>
                )}
                {typeof dialog.project !== "string" && (
                  <Choices title="Project maps" {...dialog.project} />
                )}
              </>
            )}
            <Choices title="Bundled maps" maps={dialog.bundled} />
          </>
        )}
        {dialog?.kind === "confirm" && (
          <div role="status" className="grid gap-2">
            <p>
              {dialog.source} map · <strong>{dialog.selected.name}</strong> ({dialog.selected.id})
              {dialog.selected.recipe && ` · ${dialog.selected.recipe}`}
            </p>
            <p>Opening this copy discards unsaved map edits. Your setup and seeds stay the same.</p>
          </div>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          {dialog?.kind === "confirm" && <Button onClick={dialog.confirm}>Replace draft</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
