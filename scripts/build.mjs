import { copyFile, cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outputDirectory = resolve(projectRoot, "dist");
const packagedDirectory = resolve(projectRoot, "Quick-Copy-Vault");
const compilerPath = resolve(projectRoot, "node_modules/typescript/bin/tsc");
const { QUICK_COPY_POLAR_ORG, QUICK_COPY_POLAR_BENEFIT, QUICK_COPY_POLAR_CHECKOUT, QUICK_COPY_POLAR_SANDBOX } = process.env;
const fields = [QUICK_COPY_POLAR_ORG, QUICK_COPY_POLAR_BENEFIT, QUICK_COPY_POLAR_CHECKOUT];
const sandbox = QUICK_COPY_POLAR_SANDBOX === "1";
const apiOrigin = sandbox ? "https://sandbox-api.polar.sh" : "https://api.polar.sh";
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
if (fields.some(Boolean) && (!uuid.test(QUICK_COPY_POLAR_ORG ?? "") ||
    !uuid.test(QUICK_COPY_POLAR_BENEFIT ?? "") ||
    new URL(QUICK_COPY_POLAR_CHECKOUT ?? "about:blank").origin !==
      (sandbox ? "https://sandbox.polar.sh" : "https://buy.polar.sh"))) {
  throw new Error("Provide the Polar organization ID, benefit ID, and a matching Polar checkout URL.");
}
const licenseConfig = fields.every(Boolean) ? {
  organizationId: QUICK_COPY_POLAR_ORG,
  benefitId: QUICK_COPY_POLAR_BENEFIT,
  checkoutUrl: QUICK_COPY_POLAR_CHECKOUT,
  apiOrigin,
} : null;

await rm(outputDirectory, { recursive: true, force: true });

const compilation = spawnSync(
  process.execPath,
  [compilerPath, "--project", resolve(projectRoot, "tsconfig.json")],
  { cwd: projectRoot, stdio: "inherit" },
);

if (compilation.error) throw compilation.error;
if (compilation.status !== 0) process.exit(compilation.status ?? 1);

await build({
  entryPoints: [resolve(projectRoot, "src/services/MarkdownPreview.ts")],
  outfile: resolve(outputDirectory, "services/MarkdownPreview.js"),
  bundle: true,
  format: "esm",
  target: "chrome116",
});

await build({
  entryPoints: [resolve(projectRoot, "src/linkedin/easy-apply.ts")],
  outfile: resolve(outputDirectory, "linkedin/easy-apply.js"),
  bundle: true,
  format: "iife",
  target: "chrome116",
});

await mkdir(outputDirectory, { recursive: true });
for (const file of ["popup.html", "popup.css"]) {
  await copyFile(resolve(projectRoot, file), resolve(outputDirectory, file));
}
const manifest = JSON.parse(await readFile(resolve(projectRoot, "manifest.json"), "utf8"));
if (licenseConfig) manifest.host_permissions = [`${apiOrigin}/*`];
await writeFile(resolve(outputDirectory, "manifest.json"), JSON.stringify(manifest, null, 2));
await writeFile(resolve(outputDirectory, "license-config.json"), JSON.stringify(licenseConfig));
await cp(resolve(projectRoot, "icons"), resolve(outputDirectory, "icons"), {
  recursive: true,
});

await mkdir(packagedDirectory, { recursive: true });
await cp(outputDirectory, packagedDirectory, { recursive: true, force: true });

console.log("Built the unpacked Chrome extension in dist/ and Quick-Copy-Vault/.");
