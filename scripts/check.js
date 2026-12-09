import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = path.join(root, "src");
const imageRoot = path.join(root, "image");
const javascriptFiles = [];
const importPattern = /(?:^\s*import\s*(?:[^;\n]*?\sfrom\s*)?|\bimport\s*\()(["'])(\.\.?\/[^"']+)\1/gm;

function collect(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
        const filename = path.join(directory, entry.name);
        if (entry.isDirectory()) collect(filename);
        else if (entry.isFile() && filename.endsWith(".js")) javascriptFiles.push(filename);
    }
}

collect(sourceRoot);
collect(path.join(root, "scripts"));
let failures = 0;
const spriteFiles = ["Echo.png", "Ace.png", "Blaze.png", "Rose.png", "Strike.png", "Star.png", "Demon_Basic.png", "Demon_Range.png", "Demon_Strong.png"];
for (const file of spriteFiles) {
    try {
        const image = readFileSync(path.join(imageRoot, file));
        if (image.toString("hex", 0, 8) !== "89504e470d0a1a0a" || image.readUInt32BE(16) !== 360 || image.readUInt32BE(20) !== 240) {
            throw new Error("expected a 360×240 PNG sheet");
        }
    } catch (error) {
        failures++;
        console.error(`Sprite sheet ${file}: ${error.message}`);
    }
}

for (const filename of javascriptFiles) {
    const result = spawnSync(process.execPath, ["--check", filename], { encoding: "utf8" });
    if (result.status !== 0) {
        failures++;
        process.stderr.write(`${path.relative(root, filename)}\n${result.stderr}`);
    }

    const source = readFileSync(filename, "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/(^|[^:])\/\/.*$/gm, "");
    for (const match of source.matchAll(importPattern)) {
        let target = path.resolve(path.dirname(filename), match[2]);
        if (!path.extname(target)) target += ".js";
        if (!existsSync(target)) {
            failures++;
            console.error(`Missing relative import: ${path.relative(root, filename)} -> ${match[2]}`);
        }
    }
}

const debugHtml = readFileSync(path.join(sourceRoot, "combat", "debug.html"), "utf8");
for (const [, script] of debugHtml.matchAll(/<script\s+type="module"\s*>([\s\S]*?)<\/script>/gi)) {
    const result = spawnSync(process.execPath, ["--input-type=module", "--check"], { input: script, encoding: "utf8" });
    if (result.status !== 0) {
        failures++;
        process.stderr.write(`src/combat/debug.html inline module\n${result.stderr}`);
    }
}

if (failures) process.exitCode = 1;
else console.log(`Syntax, relative imports, and ${spriteFiles.length} sprite sheet dimensions passed (${javascriptFiles.length} JavaScript files).`);
