// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PreviewImpactDialog } from "../src/components/panels/PreviewImpact.js";
import { RecipePanel, type RecipePanelProps } from "../src/components/panels/RecipePanel.js";
import { TooltipProvider } from "../src/components/ui/tooltip.js";

afterEach(cleanup);

it("distinguishes changed selections, unobserved fields and joint edits", () => {
  render(
    <TooltipProvider>
      <PreviewImpactDialog
        report={{
          generation: 3,
          mapSeed: 120,
          gameSeed: 22,
          tiles: 100,
          controls: [],
          selection: { label: "Candidate", index: 0 },
          comparison: {
            generation: 1,
            selection: { label: "Candidate", index: 2 },
            edits: [
              { path: "Wind", before: "1", after: "2" },
              { path: "Sea", before: "2", after: "3" },
            ],
            inputs: [],
            reach: [],
            fields: [
              { id: "r", label: "Rivers", changed: 0 },
              { id: "c", label: "Cover", changed: null },
            ],
          },
        }}
      />
    </TooltipProvider>
  );
  fireEvent.click(screen.getByRole("button", { name: "Inspect preview changes" }));
  const dialog = screen.getByRole("dialog").textContent;
  expect(dialog).toContain("Counts compare different candidates");
  expect(dialog).toContain("Combined result of all edits");
  expect(dialog).toContain("Unchanged (1)");
  expect(dialog).toContain("Unavailable: Cover");
});

it("edits a focused scalar without replacing the other portable settings", () => {
  const onChange = vi.fn();
  render(
    <TooltipProvider>
      <RecipePanel
        config={{ wind: "west", sea: 0.6 }}
        configSchema={{
          type: "object",
          properties: {
            wind: { type: "string", title: "Wind", anyOf: [{ const: "west" }, { const: "east" }] },
            sea: { type: "number", title: "Sea datum" },
          },
          required: ["wind", "sea"],
        }}
        onConfigChange={onChange}
        recipeOptions={[{ value: "test", label: "Test" }]}
        mapPicker={{ draft: { id: "test", name: "Test" }, dialog: null, onOpenChange: vi.fn() }}
        focusRoot="wind"
        recipeId="test"
        onRecipeChange={vi.fn()}
        onImportConfig={vi.fn()}
        onExportConfig={vi.fn()}
        isDirty={false}
        configEditingEnabled
      />
    </TooltipProvider>
  );
  expect(screen.queryByText("Sea datum")).toBeNull();
  const choice = screen.getByText("west", { selector: "button span" }).closest("button")!;
  expect(choice.textContent).toMatch(/west/i);
  fireEvent.keyDown(choice, { key: "ArrowDown" });
  fireEvent.click(screen.getByRole("option", { name: /east/i }));
  expect(onChange).toHaveBeenCalledWith({ wind: "east", sea: 0.6 });
});

describe("RecipePanel overrides toggle", () => {
  it("reports overrides enablement through the single Power icon toggle", () => {
    const onConfigEditingEnabledChange = vi.fn();

    render(
      <TooltipProvider>
        <RecipePanel
          config={{}}
          configSchema={{ type: "object", properties: {} }}
          onConfigChange={vi.fn()}
          recipeOptions={[{ value: "standard", label: "Standard" }]}
          mapPicker={{
            draft: { id: "studio-current", name: "Studio Current" },
            dialog: null,
            onOpenChange: vi.fn(),
          }}
          recipeId="standard"
          onRecipeChange={vi.fn()}
          onSaveToCurrent={vi.fn()}
          onSaveAsNew={vi.fn()}
          onImportConfig={vi.fn()}
          onExportConfig={vi.fn()}
          isDirty={false}
          configEditingEnabled={false}
          onConfigEditingEnabledChange={onConfigEditingEnabledChange}
        />
      </TooltipProvider>
    );

    // One control, one signal (flat-and-flush delta 3): no Switch, no
    // Editing/Locked caption — a fixed Power glyph whose highlight and
    // aria-pressed carry the state.
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryByText("Locked")).toBeNull();
    const toggle = screen.getByRole("button", { name: "Enable Overrides" });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(toggle);

    expect(onConfigEditingEnabledChange).toHaveBeenCalledWith(true);
  });
});

describe("RecipePanel scoped stage restore (flat-and-flush deltas 5+8, re-cut)", () => {
  const configSchema = {
    type: "object",
    properties: {
      elevation: {
        type: "object",
        title: "Elevation",
        properties: {
          seaLevel: { type: "number", title: "Sea level", default: 0.6 },
          mountainDensity: { type: "number", title: "Mountain density", default: 0.3 },
        },
      },
      climate: {
        type: "object",
        title: "Climate",
        properties: {
          rainfall: {
            type: "string",
            title: "Rainfall",
            enum: ["arid", "temperate", "wet"],
            default: "temperate",
          },
        },
      },
    },
  };

  // The LOADED config: elevation was loaded off-default (0.7), climate at the
  // schema default. The working config drifts elevation further (0.85).
  const baselineConfig = {
    elevation: { seaLevel: 0.7, mountainDensity: 0.3 },
    climate: { rainfall: "temperate" },
  };

  const renderPanel = (
    onConfigChange: (next: unknown) => void,
    configEditingEnabled = true,
    onCheckSaveStatus?: () => void,
    saveActions: Pick<RecipePanelProps, "onSaveToCurrent" | "onSaveAsNew" | "saveReview"> = {
      onSaveToCurrent: vi.fn(),
      onSaveAsNew: vi.fn(),
    }
  ) =>
    render(
      <TooltipProvider>
        <RecipePanel
          config={{
            elevation: { seaLevel: 0.85, mountainDensity: 0.3 },
            climate: { rainfall: "temperate" },
          }}
          baselineConfig={baselineConfig}
          onCheckSaveStatus={onCheckSaveStatus}
          {...saveActions}
          configSchema={configSchema}
          onConfigChange={onConfigChange}
          recipeOptions={[{ value: "standard", label: "Standard" }]}
          mapPicker={{
            draft: { id: "studio-current", name: "Studio Current" },
            dialog: null,
            onOpenChange: vi.fn(),
          }}
          recipeId="standard"
          onRecipeChange={vi.fn()}
          onImportConfig={vi.fn()}
          onExportConfig={vi.fn()}
          isDirty={false}
          configEditingEnabled={configEditingEnabled}
          onConfigEditingEnabledChange={vi.fn()}
        />
      </TooltipProvider>
    );

  it("separates the historical target from the editor and withholds both writes during review", () => {
    const onKeepDraft = vi.fn();
    renderPanel(vi.fn(), true, undefined, {
      onSaveToCurrent: vi.fn(),
      onSaveAsNew: vi.fn(),
      saveReview: {
        requestId: "first-request",
        target: { name: "River Trial", id: "river-trial" },
        message: "Saved and deployed.",
        onKeepDraft,
      },
    });
    const review = screen.getByRole("region", { name: "Previous Save" });
    expect(review.textContent).toContain("Submitted: River Trial (river-trial)");
    expect(review.textContent).toContain("Editing: Studio Current (studio-current)");
    expect(review.textContent).toContain("first-request");
    fireEvent.click(screen.getByRole("button", { name: "Keep draft for Save As" }));
    expect(onKeepDraft).toHaveBeenCalledOnce();
    fireEvent.keyDown(screen.getByRole("button", { name: "File" }), { key: "Enter" });
    expect(screen.queryAllByRole("menuitem", { name: /Save & Deploy/ })).toHaveLength(0);
    expect(screen.getByRole("menuitem", { name: /Export/ })).toBeTruthy();
  });

  it("explains how to keep edits before offering only Save As", () => {
    const onSaveAsNew = vi.fn();
    renderPanel(vi.fn(), true, undefined, { onSaveAsNew });
    fireEvent.keyDown(screen.getByRole("button", { name: "Save & Deploy As" }), { key: "Enter" });
    expect(screen.queryByRole("menuitem", { name: "Save & Deploy" })).toBeNull();
    expect(screen.getByRole("menuitem", { name: /Export/ })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: /Import/ })).toBeTruthy();
    const create = screen.getByRole("menuitem", {
      name: "Save & Deploy As…",
      description: /keep your edits.*Reopen a project map/,
    });
    fireEvent.click(create);
    expect(onSaveAsNew).toHaveBeenCalledOnce();
  });

  it("keeps status and export available after an unverified draft's Save As times out", () => {
    const check = vi.fn();
    renderPanel(vi.fn(), true, check, { onSaveAsNew: vi.fn() });
    fireEvent.click(screen.getByRole("button", { name: "Check status" }));
    expect(check).toHaveBeenCalledOnce();
    fireEvent.keyDown(screen.getByRole("button", { name: "File" }), { key: "Enter" });
    expect(screen.queryByRole("menuitem", { name: "Save & Deploy" })).toBeNull();
    expect(
      screen.getByRole("menuitem", { name: "Save & Deploy As…" }).getAttribute("aria-disabled")
    ).toBe("true");
    expect(screen.getByRole("menuitem", { name: /Export/ }).getAttribute("aria-disabled")).not.toBe(
      "true"
    );
    expect(screen.queryByText(/Reopen a project map/)).toBeNull();
  });

  it("keeps edits and status reads available but blocks both writes after a timeout", () => {
    const check = vi.fn();
    const edit = vi.fn();
    renderPanel(edit, true, check);
    fireEvent.click(screen.getByRole("button", { name: "Check status" }));
    expect(check).toHaveBeenCalledOnce();
    expect(
      (screen.getByRole("button", { name: "Discard Changes to Elevation" }) as HTMLButtonElement)
        .disabled
    ).toBe(false);
    fireEvent.keyDown(screen.getByRole("button", { name: "File" }), { key: "Enter" });
    const writes = screen.getAllByRole("menuitem", { name: /Save & Deploy/ });
    expect(writes).toHaveLength(2);
    for (const write of writes) expect(write.getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByRole("menuitem", { name: /Export/ }).getAttribute("aria-disabled")).not.toBe(
      "true"
    );
  });

  it("change-gates the per-stage Discard icon and rolls only that stage back to the loaded config", () => {
    const onConfigChange = vi.fn();
    renderPanel(onConfigChange);

    // Delta 8 (re-keyed): the Discard icon is present ONLY on the stage with
    // working changes vs the LOADED config — absent, not disabled, on the
    // clean one.
    expect(screen.getByRole("button", { name: "Discard Changes to Elevation" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Discard Changes to Climate" })).toBeNull();

    // Delta 5: the dialog copy names the one stage it acts on; confirming
    // rolls ONLY that stage back to the loaded config's values (0.7 — the
    // baseline, NOT the 0.6 schema default; one resolution path).
    fireEvent.click(screen.getByRole("button", { name: "Discard Changes to Elevation" }));
    expect(
      screen.getByText(
        "This will discard your working changes to Elevation, restoring the values from the selected config."
      )
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));

    expect(onConfigChange).toHaveBeenCalledWith({
      elevation: { seaLevel: 0.7, mountainDensity: 0.3 },
      climate: { rainfall: "temperate" },
    });
  });

  it("offers Reset to Defaults behind the stage options menu and patches to schema defaults", () => {
    const onConfigChange = vi.fn();
    renderPanel(onConfigChange);

    // The destructive defaults reset lives BEHIND the options menu, not on
    // the header row (the Eraser semantics moved there in the re-cut).
    const optionsTrigger = screen.getByRole("button", { name: "Elevation Options" });
    fireEvent.keyDown(optionsTrigger, { key: "Enter" });
    fireEvent.click(screen.getByRole("menuitem", { name: /Reset to Defaults/ }));

    expect(
      screen.getByText("This will reset Elevation to the recipe's default values.")
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));

    expect(onConfigChange).toHaveBeenCalledWith({
      elevation: { seaLevel: 0.6, mountainDensity: 0.3 },
      climate: { rainfall: "temperate" },
    });
  });

  it("keeps stage restore controls observational while overrides are disabled", () => {
    const onConfigChange = vi.fn();
    renderPanel(onConfigChange, false);

    const discard = screen.getByRole("button", { name: "Discard Changes to Elevation" });
    expect((discard as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(discard);

    const optionsTrigger = screen.getByRole("button", { name: "Elevation Options" });
    fireEvent.keyDown(optionsTrigger, { key: "Enter" });
    const reset = screen.getByRole("menuitem", { name: /Reset to Defaults/ });
    expect(reset.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(reset);

    expect(onConfigChange).not.toHaveBeenCalled();
    expect(screen.queryByText(/This will (discard|reset)/)).toBeNull();
  });
});
