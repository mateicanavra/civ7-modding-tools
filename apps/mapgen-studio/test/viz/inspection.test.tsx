// @vitest-environment jsdom
import { TooltipProvider } from "@civ7/mapgen-studio-ui";
import { fireEvent, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Explore } from "@/features/explore/Explore";
import "../controllers/_setup";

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
    fireEvent.click(getByRole("button", { name: "Field" }));
    expect(getByText("East")).toBeTruthy();
    expect(queryByText("No river")).toBeNull();
    expect(queryByText("Possible starting site")).toBeNull();
  } finally {
    canvas.mockRestore();
  }
});
