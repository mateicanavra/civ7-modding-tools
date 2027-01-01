import { Diff, Pin, PinOff, SquarePen } from "lucide-react";
import { IconButton } from "../ui/icon-button.js";
import { Select, SelectContent, SelectItem, SelectTrigger } from "../ui/select.js";
import { Switch } from "../ui/switch.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip.js";
import { SegmentedControl } from "./SegmentedControl.js";

export interface PreviewComparisonProps {
  name: string;
  seed: string;
  pinned?: { name: string; seed: string };
  showing: "draft" | "pinned";
  onShow(value: "draft" | "pinned"): void;
  onPin?: () => void;
  onUnpin?: () => void;
  picker?: {
    options: { id: string; label: string }[];
    selected: string;
    choose(id: string): void;
  };
  full?: boolean;
}

/** The two observations are alternatives. Highlighting is independent of this choice. */
export function PreviewComparison({
  name,
  seed,
  pinned,
  showing,
  onShow,
  onPin,
  onUnpin,
  picker,
  full,
}: PreviewComparisonProps) {
  const active = showing === "pinned" && pinned ? pinned : { name, seed };
  const differentSeeds = pinned && pinned.seed !== seed;
  return (
    <>
      <div className="flex min-h-7 items-center gap-1">
        <h2
          className="min-w-0 flex-1 truncate font-semibold text-sm"
          title={`${active.name} · Seed ${active.seed}`}
        >
          {active.name}
        </h2>
        {picker && (
          <Select value={picker.selected} onValueChange={picker.choose}>
            <SelectTrigger
              aria-label="Pinned preview"
              className="w-auto gap-1 border-0 bg-transparent px-1"
            >
              {picker.options.length} pins
            </SelectTrigger>
            <SelectContent>
              {picker.options.map(({ id, label }) => (
                <SelectItem key={id} value={id}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {onPin && (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex">
                <IconButton aria-label="Pin preview" onClick={onPin} disabled={full}>
                  <Pin className="size-4" />
                </IconButton>
              </span>
            </TooltipTrigger>
            <TooltipContent>
              {full ? "Unpin a preview to keep another" : "Pin preview"}
            </TooltipContent>
          </Tooltip>
        )}
        {onUnpin && (
          <Tooltip>
            <TooltipTrigger asChild>
              <IconButton aria-label="Unpin" onClick={onUnpin} active={!pinned}>
                <PinOff className="size-4" />
              </IconButton>
            </TooltipTrigger>
            <TooltipContent>Unpin baseline</TooltipContent>
          </Tooltip>
        )}
      </div>
      {pinned && (
        <SegmentedControl
          aria-label="Preview comparison"
          value={showing}
          onValueChange={onShow}
          className="grid w-full grid-cols-2 [&_button]:h-auto [&_button]:min-h-8 [&_button]:flex-col [&_button]:justify-center [&_button]:gap-0.5 [&_button]:py-1 [&_button[aria-pressed=true]]:bg-primary [&_button[aria-pressed=true]]:text-primary-foreground"
          items={[
            {
              value: "pinned",
              label: "Pinned",
              tooltip: `${pinned.name} · Seed ${pinned.seed}`,
              children: (
                <>
                  <span className="flex items-center gap-1.5">
                    <Pin className="size-3.5" />
                    Pinned
                  </span>
                  {differentSeeds && <span className="font-mono">{pinned.seed}</span>}
                </>
              ),
            },
            {
              value: "draft",
              label: "Draft",
              tooltip: `${name} · Seed ${seed}`,
              children: (
                <>
                  <span className="flex items-center gap-1.5">
                    <SquarePen className="size-3.5" />
                    Draft
                  </span>
                  {differentSeeds && <span className="font-mono">{seed}</span>}
                </>
              ),
            },
          ]}
        />
      )}
    </>
  );
}

export function ChangeToggle({
  checked,
  onCheckedChange,
}: {
  checked: boolean;
  onCheckedChange(value: boolean): void;
}) {
  return (
    <label className="flex items-center gap-2 font-medium">
      <Diff className="size-4" />
      Show changes
      <Switch className="ml-auto" checked={checked} onCheckedChange={onCheckedChange} />
    </label>
  );
}
