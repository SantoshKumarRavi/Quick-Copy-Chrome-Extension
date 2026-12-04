import assert from "node:assert/strict";
import test from "node:test";

import { ThemeService } from "../dist/services/ThemeService.js";

test("loads, toggles, and persists the selected theme", async () => {
  const previousChrome = globalThis.chrome;
  const previousDocument = globalThis.document;
  const storage = { quickCopyTheme: "dark" };
  globalThis.chrome = {
    storage: {
      local: {
        async get(key) {
          return { [key]: storage[key] };
        },
        async set(values) {
          Object.assign(storage, values);
        },
      },
    },
  };
  globalThis.document = { documentElement: { dataset: {} } };

  try {
    const observedThemes = [];
    const service = new ThemeService((theme) => observedThemes.push(theme));
    await service.initialize();
    assert.equal(document.documentElement.dataset.theme, "dark");

    await service.toggle();
    assert.equal(storage.quickCopyTheme, "light");
    assert.equal(document.documentElement.dataset.theme, "light");

    const reopened = new ThemeService((theme) => observedThemes.push(theme));
    await reopened.initialize();
    assert.equal(document.documentElement.dataset.theme, "light");
    assert.deepEqual(observedThemes, ["dark", "light", "light"]);
  } finally {
    if (previousChrome === undefined) delete globalThis.chrome;
    else globalThis.chrome = previousChrome;
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});
