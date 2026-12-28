/// <reference types="vitest/jsdom" />

import { afterAll } from "vitest";

// Vitest installs jsdom's Storage constructor but can leave Node's stores on
// globalThis (also window). Bind the same realm before the authoring store hydrates.
for (const key of ["localStorage", "sessionStorage"] as const) {
  const original = Object.getOwnPropertyDescriptor(globalThis, key);
  Object.defineProperty(globalThis, key, {
    configurable: true,
    get: () => jsdom.window[key],
  });
  afterAll(() => {
    if (original) Object.defineProperty(globalThis, key, original);
    else Reflect.deleteProperty(globalThis, key);
  });
}
