import { cp, mkdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = path.resolve(root, "dist");
if (output !== path.join(root, "dist")) throw new Error("Refusing to write outside the project dist directory.");

const manifest = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
if (!manifest.dependencies?.["simplex-noise"]) throw new Error("simplex-noise must be a declared production dependency.");
const noiseSource = path.join(root, "node_modules", "simplex-noise");
await readFile(path.join(noiseSource, "dist", "esm", "simplex-noise.js"));

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await cp(path.join(root, "index.html"), path.join(output, "index.html"));
await cp(path.join(root, "bw-ui.css"), path.join(output, "bw-ui.css"));
await cp(path.join(root, "src"), path.join(output, "src"), { recursive: true });
await cp(path.join(root, "image"), path.join(output, "image"), { recursive: true });
await cp(noiseSource, path.join(output, "node_modules", "simplex-noise"), { recursive: true });
console.log("Static production package created in dist/ with simplex-noise served locally.");
