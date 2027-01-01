// @vitest-environment jsdom
import { TooltipProvider } from "@civ7/mapgen-studio-ui";
import { fireEvent, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Explore } from "@/features/explore/Explore";
import "../controllers/_setup";

it("keeps a recipe's own tile reading and comparison distinct and hides stale measurements", () => {
  const canvas = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  try {
    const view = (wind: string) => ({
      grid: { width: 1, height: 1, wrap: false, cells: [{ ground: "flat", biome: "plains" }] },
      defaultLensId: "wind",
      lenses: [
        {
          id: "wind",
          name: "Wind",
          note: "At the pass",
          legend: [],
          options: {},
          readings: { values: [wind], indices: new Uint32Array([0]) },
        },
      ],
    });
    const before = view("Calm");
    const after = view("Gust");
    const comparison = {
      generation: 1,
      before,
      edits: [],
      fields: [
        {
          id: "wind-speed",
          label: "Wind speed",
          changed: 1,
          meta: undefined,
          maxDelta: 3,
          before: new Uint8Array([1]),
          after: new Uint8Array([4]),
        },
      ],
    };
    const pins = {
      name: "Delta test",
      pins: [{ generation: 1, seed: 0, name: "Delta test" }],
      selected: 1,
      reference: before,
      fieldId: undefined,
      atLimit: false,
      pin: vi.fn(),
      choose: vi.fn(),
      remove: vi.fn(),
      chooseField: vi.fn(),
    };
    const panel = (dirty: boolean, pinned: boolean) => (
      <TooltipProvider>
        <Explore
          title="Delta"
          seed="0"
          generation={2}
          view={after}
          comparison={comparison}
          baselines={pinned ? pins : undefined}
          dirty={dirty}
          grid={false}
          viewport={{ width: 1280, height: 720 }}
          top={0}
          bottom={0}
        />
      </TooltipProvider>
    );
    const ui = render(panel(false, false));
    expect(ui.queryByRole("group", { name: "Preview comparison" })).toBeNull();
    ui.rerender(panel(false, true));
    const surface = ui.getByLabelText("Delta · Wind");
    expect(surface.style.width).toBe("1280px");
    expect(surface.style.height).toBe("720px");
    expect(ui.getByRole("heading", { name: "Delta test" }).title).toContain("Seed 0");
    fireEvent.keyDown(surface, { key: "ArrowRight" });
    expect(ui.getByText("Wind speed: 1 → 4")).toBeTruthy();
    fireEvent.click(ui.getByRole("button", { name: "Pinned" }));
    expect(ui.getByText("Calm")).toBeTruthy();
    expect(ui.getByText("Wind speed: 1 → 4")).toBeTruthy();
    fireEvent.click(ui.getByRole("switch", { name: "Show changes" }));
    expect(ui.getByText("Calm")).toBeTruthy();
    expect(ui.queryByText("Wind speed: 1 → 4")).toBeNull();
    fireEvent.click(ui.getByRole("button", { name: "Draft" }));
    expect(ui.getByText("Gust")).toBeTruthy();
    expect(ui.queryByRole("combobox", { name: "Compare field" })).toBeNull();
    fireEvent.click(ui.getByRole("switch", { name: "Show changes" }));
    expect(ui.getByText("Wind speed: 1 → 4")).toBeTruthy();
    ui.rerender(panel(true, true));
    expect(ui.queryByText(/Wind speed/)).toBeNull();
    expect(ui.queryByRole("button", { name: "Pin preview" })).toBeNull();
  } finally {
    canvas.mockRestore();
  }
});

it("uses the declared lens and plot keys on a bounded map without inventing evidence", () => {
  const canvas = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  try {
    const fields = {
      name: "Field",
      note: "Observed index",
      legend: [],
      options: {},
      readings: { values: ["West", "East"], indices: new Uint32Array([0, 1]) },
    };
    const { getByRole, getByLabelText, getByText, queryByText } = render(
      <TooltipProvider>
        <Explore
          title="Delta"
          seed="0"
          view={{
            grid: {
              width: 2,
              height: 1,
              wrap: false,
              cells: [
                { ground: "flat", biome: "grassland" },
                { ground: "hill", biome: "desert" },
              ],
            },
            defaultLensId: "wind",
            lenses: [
              { ...fields, id: "ridge" },
              {
                ...fields,
                id: "wind",
                name: "Wind",
                readings: { values: ["Calm", "Gust"], indices: new Uint32Array([0, 1]) },
              },
            ],
          }}
          dirty={false}
          grid={false}
          viewport={{ width: 1280, height: 720 }}
          top={0}
          bottom={0}
        />
      </TooltipProvider>
    );
    const surface = getByLabelText("Delta · Wind");
    fireEvent.keyDown(surface, { key: "ArrowRight" });
    expect(getByText("Gust")).toBeTruthy();
    fireEvent.keyDown(surface, { key: "ArrowRight" });
    expect(getByText("Gust")).toBeTruthy();
    fireEvent.keyDown(getByRole("combobox", { name: "Map layer" }), { key: "ArrowDown" });
    fireEvent.click(getByRole("option", { name: "Field" }));
    expect(getByText("East")).toBeTruthy();
    expect(queryByText("No river")).toBeNull();
    expect(queryByText("Possible starting site")).toBeNull();
  } finally {
    canvas.mockRestore();
  }
});
