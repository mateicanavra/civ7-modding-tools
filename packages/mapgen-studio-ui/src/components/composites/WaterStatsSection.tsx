// ============================================================================
// WATER STATS SECTION
// ============================================================================
// Hydrology/lake/floodplain run statistics inside the ExplorePanel dock.
// Presentational only — the numbers come from the riverLakeInspector summary
// (manifest-derived counts). This is a STATS surface, not a proof ledger:
// claim/acceptance bookkeeping lives in the semantic module and the project
// docs, never in product chrome. Each row shows preview tile counts and
// jump-to-layer chips for the underlying evidence.
// ============================================================================

import { Droplets, TriangleAlert } from "lucide-react";
import { useId } from "react";
import { Badge } from "../ui/badge.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip.js";
import { DisclosureHeader } from "./DisclosureHeader.js";

// ============================================================================
// Types (package-owned narrow structural stand-ins — LEDGER row 22)
// ============================================================================
// The component reads ONLY these fields; the app's wide viz-domain types
// (`riverLakeInspector`'s `RiverLakeFloodplainInspectorSummary` /
// `RiverLakeInspectorLayerRef`) conform structurally. The component is generic
// over the layer-ref type so the ref handed back through `onLayerSelect` keeps
// the caller's WIDER type (the app jump handler reads fields beyond this
// contract — e.g. stepId/visibility — off the refs it supplied itself).

/** Narrow structural stand-in for a viz evidence-layer reference. */
export interface WaterStatsLayerRef {
  /** Concrete layer key (jump target identity). */
  layerKey: string;
  /** Matches the count prefix when several layers have the same type. */
  layerNumber?: number;
  /** Semantic data-type key (drives the chip's short label heuristics). */
  dataTypeKey: string;
  /** Human label (chip accessible name). */
  label: string;
  /** Presentation slice actually rendered: category label + data color. */
  presentation: {
    categoryLabel: string;
    palette: { activeColor: string };
  };
}

/** One stats line per data family. */
export interface WaterStatsRow<TRef extends WaterStatsLayerRef = WaterStatsLayerRef> {
  rowKey: string;
  label: string;
  counts: Readonly<Record<string, number>>;
  layerRefs: readonly TRef[];
}

/** Narrow structural stand-in for the river/lake/floodplain inspector summary. */
export interface WaterStatsSummary<TRef extends WaterStatsLayerRef = WaterStatsLayerRef> {
  rows: readonly WaterStatsRow<TRef>[];
}

// ============================================================================
// Props
// ============================================================================
export interface WaterStatsSectionProps<TRef extends WaterStatsLayerRef = WaterStatsLayerRef> {
  /** Inspector summary built from the current viz manifest (null = no run). */
  summary: WaterStatsSummary<TRef> | null | undefined;
  /** Jump the explore selection to an evidence layer. */
  onLayerSelect?: (ref: TRef) => void;
  /** Whether the row list is expanded (controlled). */
  expanded: boolean;
  /** Callback when the disclosure toggles. */
  onExpandedChange: (expanded: boolean) => void;
}

// Inventory keys ('how many layers exist / are shown / are debug') are
// manifest bookkeeping, not run information — only semantic counts render.
const INVENTORY_COUNT_KEYS = new Set(["layers", "default", "debug"]);

const isWarning = ([key, value]: [string, number]): boolean =>
  value > 0 && /mismatch|reject|drift/i.test(key);

const formatLayerButtonLabel = (ref: WaterStatsLayerRef): string => {
  if (ref.dataTypeKey.includes("flowPermanenceProxy")) return "permanence";
  if (ref.dataTypeKey.includes("streamOrderProxy")) return "stream order";
  if (ref.dataTypeKey.includes("upstreamArea")) return "upstream area";
  if (ref.dataTypeKey.includes("projectedRiverMask")) return "projected";
  if (ref.dataTypeKey.includes("plannedMinorRiverMask")) return "minor";
  if (ref.dataTypeKey.includes("plannedMajorRiverMask")) return "major";
  if (ref.dataTypeKey.includes("engineRiverMask")) return "terrain";
  if (ref.dataTypeKey.includes("Metadata")) return "metadata";
  if (ref.dataTypeKey.includes("engineMinorRiverMask")) return "minor meta";
  if (ref.dataTypeKey.includes("riverMismatchMask")) return "mismatch";
  if (ref.dataTypeKey.includes("lakePlan")) return "lake plan";
  if (ref.dataTypeKey.includes("plannedLakeMask")) return "planned";
  if (ref.dataTypeKey.includes("engineLakeMask")) return "preview";
  if (ref.dataTypeKey.includes("rejectedLakeMask")) return "rejected";
  if (ref.dataTypeKey === "ecology.features.floodplainIntentMask") return "plan";
  if (ref.dataTypeKey === "map.ecology.features.floodplainIntentMask") return "apply input";
  if (ref.dataTypeKey.includes("floodplainAppliedMask")) return "applied";
  if (ref.dataTypeKey.includes("floodplainRejectedMask")) return "fp rejected";
  if (ref.dataTypeKey.includes("featureType")) return "features";
  if (ref.dataTypeKey.includes("rejectionMask")) return "all rejects";
  const parts = ref.dataTypeKey.split(".");
  return parts[parts.length - 1] ?? ref.dataTypeKey;
};

// ============================================================================
// Component
// ============================================================================
/**
 * Show each family's counts and layer jumps as the preview streams in.
 * A layer can appear in multiple rows and masks can overlap on the same
 * tile. Only the concrete layers can be counted across rows.
 */
export function WaterStatsSection<TRef extends WaterStatsLayerRef>({
  summary,
  onLayerSelect,
  expanded,
  onExpandedChange,
}: WaterStatsSectionProps<TRef>) {
  // Instance-scoped id (before the early return — hooks are unconditional):
  // the section renders on docs pages and in design compositions where
  // multiple instances coexist; a hardcoded id would cross-wire aria-controls.
  const listId = useId();
  const allRows = summary?.rows ?? [];
  const rows = allRows
    .map((row) => ({
      rowKey: row.rowKey,
      label: row.label,
      counts: Object.entries(row.counts).filter(([key]) => !INVENTORY_COUNT_KEYS.has(key)),
      layerRefs: row.layerRefs,
    }))
    .filter((row) => row.counts.length > 0 || row.layerRefs.length > 0);
  if (rows.length === 0) return null;

  const textSecondary = "text-muted-foreground";
  const textMuted = "text-muted-foreground/70";
  const borderSubtle = "border-border-subtle";

  const layerCount = new Set(rows.flatMap((row) => row.layerRefs.map((ref) => ref.layerKey))).size;
  const hasWarning = rows.some((row) => row.counts.some(isWarning));

  return (
    <>
      <div className={`flex-shrink-0 border-b ${borderSubtle}`}>
        <DisclosureHeader
          className="px-3 py-2"
          expanded={expanded}
          onToggle={onExpandedChange}
          controls={listId}
          icon={<Droplets className={`w-3.5 h-3.5 shrink-0 ${textSecondary}`} />}
          title={
            <span className={`text-data font-semibold ${textSecondary} uppercase tracking-wider`}>
              Water stats
            </span>
          }
          summary={
            <span className={`text-label truncate ${textMuted}`}>
              {layerCount} {layerCount === 1 ? "layer" : "layers"}
            </span>
          }
          trailing={
            expanded ? (
              <span className={`text-label ${textMuted}`}>Preview tiles</span>
            ) : hasWarning ? (
              <TriangleAlert className="size-3.5 text-warning" aria-label="Water warnings" />
            ) : null
          }
        />
      </div>
      {expanded ? (
        <div
          id={listId}
          className={`flex-shrink-0 border-b ${borderSubtle} max-h-[220px] overflow-y-auto`}
        >
          {rows.map((row) => (
            <div
              key={row.rowKey}
              className={`px-3 py-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 border-b last:border-b-0 ${borderSubtle}`}
            >
              <span className={`text-data min-w-[88px] ${textSecondary}`}>{row.label}</span>
              {row.counts.map(([key, value]) => (
                <Badge key={key} variant={isWarning([key, value]) ? "warning" : "neutral"}>
                  {key} {value}
                </Badge>
              ))}
              {row.layerRefs.map((ref) => {
                const prefix = ref.layerNumber ? `#${ref.layerNumber} ` : "";
                const refTitle = `${prefix}${ref.label} · ${ref.presentation.categoryLabel}`;
                return (
                  <Tooltip key={ref.layerKey}>
                    <TooltipTrigger asChild>
                      <Badge asChild variant="interactive">
                        <button
                          type="button"
                          onClick={() => onLayerSelect?.(ref)}
                          aria-label={refTitle}
                        >
                          {/* Module-owned DATA color: the palette hue travels with
                              the semantic layer ref (it matches how the mask renders
                              on the map), so an inline style is legal here per the
                              system.md data-color rule — it is matter, not chrome. */}
                          <span
                            aria-hidden="true"
                            className="h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{ background: ref.presentation.palette.activeColor }}
                          />
                          <span className="truncate">
                            {prefix}
                            {formatLayerButtonLabel(ref)}
                          </span>
                        </button>
                      </Badge>
                    </TooltipTrigger>
                    <TooltipContent>{refTitle}</TooltipContent>
                  </Tooltip>
                );
              })}
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
}
