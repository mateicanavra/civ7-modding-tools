import { fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AppHeader, type AppHeaderProps } from "../src/components/composites/AppHeader.js";
import { TooltipProvider } from "../src/components/ui/tooltip.js";

// Config-precedence pins (P7): the saved-config selector claims the file only
// while the authored setup state equals the file-derived state. Once drifted,
// the selector itself goes "Custom" (warning emphasis) and the companion
// Re-apply affordance restores the file exactly. Static markup cannot open
// the Radix select, so these pins assert the drifted chrome + affordances.
// Args are the E4a `AppHeaderSetupState` view-model (structure-rewire §5) —
// the app container derives it; here it is a plain structural fixture.

function header(overrides: Partial<AppHeaderProps> = {}) {
  return (
    <TooltipProvider>
      <AppHeader
        themePreference="dark"
        onThemeCycle={vi.fn()}
        showGrid={false}
        onShowGridChange={vi.fn()}
        setup={{
          savedConfig: { id: "tot-config", displayName: "ToT Config" },
          leaderId: "",
          civilizationId: "",
          difficultyId: "DIFFICULTY_CUSTOM",
          gameSpeedId: "",
        }}
        setupOptions={{
          savedConfigOptions: [
            { value: "", label: "No saved config" },
            { value: "tot-config", label: "ToT Config" },
          ],
          leaderOptions: [{ value: "", label: "Leader" }],
          civilizationOptions: [{ value: "", label: "Civilization" }],
          difficultyOptions: [{ value: "", label: "Difficulty" }],
          gameSpeedOptions: [{ value: "", label: "Speed" }],
        }}
        onSavedConfigChange={vi.fn()}
        onLeaderChange={vi.fn()}
        onCivilizationChange={vi.fn()}
        onDifficultyChange={vi.fn()}
        onGameSpeedChange={vi.fn()}
        gameSeed="123"
        onGameSeedChange={vi.fn()}
        {...overrides}
      />
    </TooltipProvider>
  );
}

function renderHeader(overrides: Partial<AppHeaderProps>) {
  return renderToStaticMarkup(header(overrides));
}

it("keeps signed text and its correction available across the setup disclosure", () => {
  const onGameSeedChange = vi.fn();
  const view = render(header({ onGameSeedChange }));
  const gear = screen.getByRole("button", { name: "Game setup" });
  fireEvent.click(gear);
  const input = screen.getByRole("textbox", { name: "Game seed" });
  fireEvent.change(input, { target: { value: "-" } });
  expect(onGameSeedChange).toHaveBeenCalledWith("-");
  view.rerender(header({ gameSeed: "-", gameSeedError: "Enter a whole number." }));
  expect(input.getAttribute("aria-invalid")).toBe("true");
  expect(input.getAttribute("aria-describedby")).toBe(screen.getByRole("alert").id);
  fireEvent.click(gear);
  expect(screen.getByRole("alert").textContent).toContain("Game setup");
  fireEvent.click(gear);
  expect(screen.getByRole("textbox", { name: "Game seed" }).getAttribute("value")).toBe("-");
  view.unmount();
});

it("explains Clear before confirmation and keeps Undo available across the disclosure", () => {
  const clear = vi.fn();
  const undo = vi.fn();
  const view = render(header({ setupAction: { kind: "clear", onSelect: clear } }));
  const button = (name: string) => screen.getByRole("button", { name });
  const gear = button("Game setup");
  fireEvent.click(gear);
  fireEvent.click(button("Clear options…"));
  const dialog = screen.getByRole("dialog", { name: "Clear game setup options?" });
  expect(dialog.textContent).toContain("game, map and player overrides");
  expect(dialog.textContent).toContain("Both seeds");
  fireEvent.click(button("Cancel"));
  expect(clear).not.toHaveBeenCalled();
  fireEvent.click(button("Clear options…"));
  fireEvent.click(button("Clear options"));
  expect(clear).toHaveBeenCalledTimes(1);
  view.rerender(header({ setupAction: { kind: "undo", onSelect: undo } }));
  fireEvent.click(gear);
  fireEvent.click(gear);
  fireEvent.click(button("Undo clear"));
  expect(undo).toHaveBeenCalledTimes(1);
  view.unmount();
});

describe("AppHeader saved-config precedence display", () => {
  it("claims the saved config cleanly when the setup state matches the file", () => {
    const html = renderHeader({ savedConfigModified: false });

    expect(html).not.toContain("Re-apply");
    expect(html).not.toContain("ring-warning");
  });

  it("shows Custom emphasis and the Re-apply affordance when the setup drifts from the file", () => {
    const html = renderHeader({ savedConfigModified: true });

    // The selector trigger carries the warning (Custom) emphasis...
    expect(html).toContain("ring-warning");
    // ...and the re-apply affordance names the drift and the way back.
    expect(html).toContain("Re-apply");
    expect(html).toContain("Game setup is Custom (drifted from ToT Config)");
  });
});
