import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = path.join(root, "src");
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
else console.log(`Syntax and relative imports passed (${javascriptFiles.length} JavaScript files).`);
