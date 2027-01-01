import {
  delta,
  draw,
  type Frame,
  framing,
  type Grid,
  type InspectionLens,
  lensOptions,
  type Point,
  rise,
} from "@civ7/mapgen-cartography";
import { ZoomControls } from "@civ7/mapgen-studio-ui";
import { useLayoutEffect, useRef, useState } from "react";

type View = { center: Point; zoom: number };
type Drag = { id: number; x: number; y: number; start: View; moved: boolean };

function constrain(map: Grid, center: Point, zoom: number): View {
  const height = map.height * rise;
  const half = height / (2 * zoom);
  return {
    center: [
      map.wrap
        ? ((center[0] % map.width) + map.width) % map.width
        : Math.max(map.width / (2 * zoom), Math.min(map.width - map.width / (2 * zoom), center[0])),
      Math.max(half, Math.min(height - half, center[1])),
    ],
    zoom,
  };
}

export function AtlasCanvas({
  title,
  map,
  lens,
  grid,
  width,
  selected,
  onSelect,
}: {
  title: string;
  map: Grid;
  lens: InspectionLens;
  grid: boolean;
  width: number;
  selected: number;
  onSelect(index: number): void;
}) {
  const height = (width * map.height * rise) / map.width;
  const fit: View = { center: [map.width / 2, (map.height * rise) / 2], zoom: 1 };
  const [view, setView] = useState(fit);
  const canvas = useRef<HTMLCanvasElement>(null);
  const frame = useRef<Frame | null>(null);
  const drag = useRef<Drag | null>(null);
  const buffer = useRef<{
    image: HTMLCanvasElement;
    center: Point;
    map: Grid;
    lens: InspectionLens;
    grid: boolean;
    scale: number;
  } | null>(null);
  const ratio = window.devicePixelRatio || 1;
  const scale = (view.zoom * width) / map.width;

  useLayoutEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!context || !element) return;
    // Retain a little map beyond the viewport. Panning within it copies pixels
    // without redrawing every hex. Memory stays bounded even at maximum zoom.
    const padX = Math.min(192, width / 4);
    const padY = view.zoom === 1 ? 0 : Math.min(128, height / 4);
    const w = width + 2 * padX;
    const h = height + 2 * padY;
    const cached = buffer.current;
    const image = cached?.image ?? document.createElement("canvas");
    const source = image.getContext("2d");
    if (!source) return;
    const previous = cached?.center ?? view.center;
    let dx = delta(map, view.center[0] - previous[0]) * scale;
    let dy = (view.center[1] - previous[1]) * scale;
    const pixelWidth = Math.round(w * ratio);
    const pixelHeight = Math.round(h * ratio);
    if (
      cached?.map !== map ||
      cached.lens !== lens ||
      cached.grid !== grid ||
      cached.scale !== scale ||
      image.width !== pixelWidth ||
      image.height !== pixelHeight ||
      Math.abs(dx) > padX ||
      Math.abs(dy) > padY
    ) {
      if (image.width !== pixelWidth) image.width = pixelWidth;
      if (image.height !== pixelHeight) image.height = pixelHeight;
      source.setTransform(image.width / w, 0, 0, image.height / h, 0, 0);
      draw(source, map, {
        width: w,
        height: h,
        scale,
        center: view.center,
        gridlines: grid,
        ...lensOptions(lens),
      });
      buffer.current = { image, center: view.center, map, lens, grid, scale };
      dx = 0;
      dy = 0;
    }
    context.setTransform(element.width / width, 0, 0, element.height / height, 0, 0);
    context.drawImage(image, -padX - dx, -padY - dy, w, h);
    const projection = framing(map, width, height, { scale, center: view.center });
    frame.current = projection;
    if (selected < 0) return;
    const [x, y] = projection.point(selected);
    const period = scale * map.width;
    for (const offset of map.wrap ? [-period, 0, period] : [0]) {
      context.beginPath();
      context.arc(x + offset, y, Math.max(5, scale * 0.52), 0, 2 * Math.PI);
      context.strokeStyle = "#172c32";
      context.lineWidth = 4;
      context.stroke();
      context.strokeStyle = "#fff6c7";
      context.lineWidth = 2;
      context.stroke();
    }
  }, [map, lens, grid, selected, width, height, view, scale, ratio]);

  function zoomBy(factor: number, x = width / 2, y = height / 2) {
    setView(({ center, zoom }) => {
      const next = Math.min(8, Math.max(1, zoom * factor));
      const unit = ((1 / zoom - 1 / next) * map.width) / width;
      return constrain(
        map,
        [center[0] + (x - width / 2) * unit, center[1] + (y - height / 2) * unit],
        next
      );
    });
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <canvas
        ref={canvas}
        width={Math.round(width * ratio)}
        height={Math.round(height * ratio)}
        aria-label={`${title} · ${lens.name}`}
        aria-description="Drag to pan, scroll to zoom, or use the arrow keys to select a hex."
        tabIndex={0}
        className="touch-none cursor-crosshair rounded-lg ring-1 ring-border shadow-lg active:cursor-grabbing"
        style={{ width, height }}
        onWheel={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          zoomBy(
            Math.exp(-event.deltaY * 0.002),
            event.clientX - rect.left,
            event.clientY - rect.top
          );
        }}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = {
            id: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            start: view,
            moved: false,
          };
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onPointerMove={(event) => {
          const pan = drag.current;
          if (!pan || pan.id !== event.pointerId) return;
          const dx = pan.x - event.clientX;
          const dy = pan.y - event.clientY;
          if (!pan.moved && Math.hypot(dx, dy) < 4) return;
          pan.moved = true;
          const { center, zoom } = pan.start;
          const unit = map.width / (width * zoom);
          setView(constrain(map, [center[0] + dx * unit, center[1] + dy * unit], zoom));
        }}
        onPointerUp={(event) => {
          const pan = drag.current;
          if (!pan || pan.id !== event.pointerId) return;
          drag.current = null;
          if (pan.moved || !frame.current) return;
          const rect = event.currentTarget.getBoundingClientRect();
          onSelect(frame.current.at(event.clientX - rect.left, event.clientY - rect.top));
        }}
        onKeyDown={(event) => {
          if (event.ctrlKey || event.metaKey || event.altKey) return;
          const index = selected < 0 ? (frame.current?.at(width / 2, height / 2) ?? 0) : selected;
          const x = index % map.width;
          const y = Math.floor(index / map.width);
          const moves: Record<string, number> = {
            ArrowRight:
              y * map.width + (map.wrap ? (x + 1) % map.width : Math.min(map.width - 1, x + 1)),
            ArrowLeft:
              y * map.width + (map.wrap ? (x + map.width - 1) % map.width : Math.max(0, x - 1)),
            ArrowUp: Math.min(map.height - 1, y + 1) * map.width + x,
            ArrowDown: Math.max(0, y - 1) * map.width + x,
            Escape: -1,
          };
          const next = moves[event.key];
          if (next === undefined) return;
          event.preventDefault();
          onSelect(next);
        }}
      />
      <ZoomControls
        onZoomOut={() => zoomBy(1 / 1.5)}
        onFitView={() => setView(fit)}
        onZoomIn={() => zoomBy(1.5)}
      />
    </div>
  );
}
