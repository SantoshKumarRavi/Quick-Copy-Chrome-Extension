import { copyFile, cp, mkdir, rm } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outputDirectory = resolve(projectRoot, "dist");
const compilerPath = resolve(projectRoot, "node_modules/typescript/bin/tsc");

await rm(outputDirectory, { recursive: true, force: true });

const compilation = spawnSync(
  process.execPath,
  [compilerPath, "--project", resolve(projectRoot, "tsconfig.json")],
  { cwd: projectRoot, stdio: "inherit" },
);

if (compilation.error) throw compilation.error;
if (compilation.status !== 0) process.exit(compilation.status ?? 1);

await mkdir(outputDirectory, { recursive: true });
for (const file of ["manifest.json", "popup.html", "popup.css"]) {
  await copyFile(resolve(projectRoot, file), resolve(outputDirectory, file));
}
await cp(resolve(projectRoot, "icons"), resolve(outputDirectory, "icons"), {
  recursive: true,
});

console.log("Built the unpacked Chrome extension in dist/.");
