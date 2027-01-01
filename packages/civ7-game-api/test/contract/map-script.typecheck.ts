import "@civ7/game-api/map-script";

// @ts-expect-error The map realm must not activate app-UI elements.
type UiTag = HTMLElementTagNameMap["fxs-button"];

// Observed calls in official scripts do not declare the host objects for consumers.
// @ts-expect-error Registration belongs to the embedded host.
type Register = typeof engine.on;
// @ts-expect-error The wonder generator's call site is not an overload declaration.
type WonderEligibility = typeof TerrainBuilder.canHaveFeatureParam;
// @ts-expect-error Resource placement helpers do not declare the native eligibility method.
type ResourceEligibility = typeof ResourceBuilder.canHaveResource;

export {};
