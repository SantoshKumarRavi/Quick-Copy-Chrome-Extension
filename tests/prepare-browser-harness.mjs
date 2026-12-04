import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const builtPage = resolve(projectRoot, "dist/popup.html");
const harnessPage = resolve(projectRoot, "dist/browser-harness.html");
const html = await readFile(builtPage, "utf8");

const browserMocks = `<script>
  const testEntries = [
    { id: "voice", name: "Salary remote", value: "salary remote preference" },
    { id: "stack", name: "Full stack", value: "typescript react developer" },
  ];
  const testStorage = {
    quickCopyEntries: testEntries,
    quickCopyTheme: window.localStorage.getItem("quickCopyTheme") ?? "light",
  };
  window.chrome.storage = {
    local: {
      get: async (key) => ({ [key]: testStorage[key] }),
      set: async (data) => {
        Object.assign(testStorage, data);
        if (typeof data.quickCopyTheme === "string")
          window.localStorage.setItem("quickCopyTheme", data.quickCopyTheme);
      },
    },
  };
  window.SpeechRecognition = class TestRecognition {
    static async available() { return "available"; }
    static async install() { return true; }
    lang = "en-IN";
    continuous = false;
    interimResults = false;
    maxAlternatives = 1;
    processLocally = false;
    onstart = null;
    onresult = null;
    onerror = null;
    onend = null;
    active = false;
    results = [];
    start() {
      this.active = true;
      this.onstart?.(new Event("start"));
      window.setTimeout(() => {
        if (!this.active) return;
        const first = Object.assign([{ transcript: "salary" }], { isFinal: true });
        this.results = [first];
        this.onresult?.({ resultIndex: 0, results: this.results });
      }, 350);
      window.setTimeout(() => {
        if (!this.active) return;
        const second = Object.assign([{ transcript: "remote" }], { isFinal: true });
        this.results = [this.results[0], second];
        this.onresult?.({ resultIndex: 1, results: this.results });
      }, 1200);
    }
    stop() {
      this.active = false;
      this.onend?.();
    }
  };
</script>`;

const scriptTag = '<script type="module" src="app.js"></script>';
if (!html.includes(scriptTag))
  throw new Error("Could not locate app entry script in built page.");
await writeFile(
  harnessPage,
  html.replace(scriptTag, `${browserMocks}${scriptTag}`),
);
console.log("Browser harness created at dist/browser-harness.html.");
