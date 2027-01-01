import { Maximize, Minus, Plus } from "lucide-react";
import { IconButton } from "../ui/icon-button.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip.js";

export interface ZoomControlsProps {
  onZoomOut(): void;
  onFitView(): void;
  onZoomIn(): void;
}

/** Camera actions for the active map viewport. */
export function ZoomControls({ onZoomOut, onFitView, onZoomIn }: ZoomControlsProps) {
  return (
    <div
      role="group"
      aria-label="Map zoom"
      className="inline-flex h-10 items-center gap-1 rounded-lg border border-border bg-popover/95 px-1.5 backdrop-blur-sm"
    >
      {[
        { label: "Zoom out", Icon: Minus, action: onZoomOut },
        { label: "Fit to view", Icon: Maximize, action: onFitView },
        { label: "Zoom in", Icon: Plus, action: onZoomIn },
      ].map(({ label, Icon, action }) => (
        <Tooltip key={label}>
          <TooltipTrigger asChild>
            <IconButton onClick={action} aria-label={label}>
              <Icon className="size-4" />
            </IconButton>
          </TooltipTrigger>
          <TooltipContent>{label}</TooltipContent>
        </Tooltip>
      ))}
    </div>
  );
}
