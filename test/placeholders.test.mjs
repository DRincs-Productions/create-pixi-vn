import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { LOCK_FILES } from "../dist/utils/pkg-utility.mjs";
import { PLACEHOLDER_FILES, PLACEHOLDERS, replacePlaceholders } from "../dist/utils/placeholders.mjs";

const reactDir = path.resolve("templates/react");
const templates = [
    ...fs.readdirSync(reactDir).map((n) => path.join(reactDir, n)),
    path.resolve("templates/lib"),
    path.resolve("templates/game-engine"),
].filter((d) => fs.existsSync(path.join(d, "package.json")));

function walk(dir, out = []) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (e.name === ".git" || e.name === "node_modules") continue;
        const p = path.join(dir, e.name);
        e.isDirectory() ? walk(p, out) : out.push(p);
    }
    return out;
}

/** Template files that contain a placeholder and are copied into the created project (lock files are not). */
function filesWithPlaceholders(template) {
    return walk(template).filter((file) => {
        if (LOCK_FILES.includes(path.basename(file))) return false;
        const content = fs.readFileSync(file, "utf-8");
        return PLACEHOLDERS.some((p) => content.includes(p));
    });
}

describe("template placeholders", () => {
    for (const template of templates) {
        const name = path.relative(path.resolve("templates"), template);

        it(`${name}: every file with a placeholder is replaced`, () => {
            const missing = filesWithPlaceholders(template)
                .map((file) => path.relative(template, file).split(path.sep).join("/"))
                .filter((file) => !PLACEHOLDER_FILES.includes(file));
            assert.deepEqual(missing, [], `add these files to PLACEHOLDER_FILES: ${missing.join(", ")}`);
        });

        it(`${name}: no placeholder is left after the replacement`, () => {
            const dest = fs.mkdtempSync(path.join(os.tmpdir(), "pixi-vn-placeholders-"));
            try {
                fs.cpSync(template, dest, {
                    recursive: true,
                    filter: (s) => ![".git", "node_modules"].includes(path.basename(s)),
                });
                replacePlaceholders(dest, "my-game", "A test game", "My Game", "com.my-game.app");
                const left = filesWithPlaceholders(dest).map((file) => path.relative(dest, file));
                assert.deepEqual(left, []);
                const pkg = JSON.parse(fs.readFileSync(path.join(dest, "package.json"), "utf-8"));
                assert.equal(pkg.name, "my-game");
            } finally {
                fs.rmSync(dest, { recursive: true, force: true });
            }
        });
    }

    it("lib playground resolves the library by its package name", () => {
        const dest = fs.mkdtempSync(path.join(os.tmpdir(), "pixi-vn-placeholders-"));
        try {
            fs.cpSync(path.resolve("templates/lib/playground"), path.join(dest, "playground"), { recursive: true });
            replacePlaceholders(dest, "my-lib", "desc", "My Lib");
            assert.match(fs.readFileSync(path.join(dest, "playground/vite.config.ts"), "utf-8"), /"my-lib": resolve\(/);
            const tsconfig = JSON.parse(fs.readFileSync(path.join(dest, "playground/tsconfig.json"), "utf-8"));
            assert.deepEqual(tsconfig.compilerOptions.paths["my-lib"], ["../src/index.ts"]);
        } finally {
            fs.rmSync(dest, { recursive: true, force: true });
        }
    });
});
