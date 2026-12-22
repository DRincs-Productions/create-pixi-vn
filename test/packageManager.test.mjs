import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import applyPackageManager from "../dist/steps/applyPackageManager.mjs";
import { detectPackageManager, getCommands, rewriteCommands } from "../dist/utils/package-manager.mjs";

const reactDir = path.resolve("templates/react");
const templates = [
    ...fs.readdirSync(reactDir).map((n) => path.join(reactDir, n)),
    path.resolve("templates/lib"),
    path.resolve("templates/game-engine"),
].filter((d) => fs.existsSync(path.join(d, "package.json")));
const managers = ["npm", "pnpm", "yarn", "bun"];

function walk(dir, out = []) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (e.name === ".git" || e.name === "node_modules") continue;
        const p = path.join(dir, e.name);
        e.isDirectory() ? walk(p, out) : out.push(p);
    }
    return out;
}

function createProject(template, pm) {
    const dest = fs.mkdtempSync(path.join(os.tmpdir(), "pixi-vn-pm-"));
    fs.cpSync(template, dest, { recursive: true, filter: (s) => ![".git", "node_modules"].includes(path.basename(s)) });
    applyPackageManager(dest, detectPackageManager(`${pm}/9.9.9 node/v22`));
    return dest;
}

/** npm commands that must survive in non-npm projects. */
const ALLOWED_NPM = /npm (publish|login|install -g|i -g)|npm@\d+|npx --yes skills@latest/;

describe("detectPackageManager", () => {
    it("reads the supported managers from the user agent", () => {
        assert.equal(detectPackageManager("pnpm/10.1.0 npm/? node/v22").name, "pnpm");
        assert.equal(detectPackageManager("bun/1.2.0 npm/? node/v22").name, "bun");
        assert.equal(detectPackageManager("yarn/4.5.0 npm/? node/v22").yarnMajor, 4);
        assert.equal(detectPackageManager("yarn/1.22.22 npm/? node/v22").yarnMajor, 1);
    });
    it("falls back to npm", () => {
        assert.equal(detectPackageManager(undefined).name, "npm");
        assert.equal(detectPackageManager("cnpm/9.0.0 node/v22").name, "npm");
    });
});

describe("rewriteCommands", () => {
    const pnpm = { name: "pnpm" };
    it("translates install, run, workspaces and local binaries", () => {
        assert.equal(rewriteCommands("run: npm i", pnpm), "run: pnpm install");
        assert.equal(rewriteCommands("npm run build && npm run dev -w playground", pnpm), "pnpm run build && pnpm --filter playground run dev");
        assert.equal(rewriteCommands('"playground:install": "npm ci -w playground"', pnpm), '"playground:install": "pnpm install --frozen-lockfile --filter playground"');
        assert.equal(rewriteCommands("run: npm ci --workspaces=false", pnpm), "run: pnpm install --frozen-lockfile --ignore-workspace");
        assert.equal(rewriteCommands("run: npx tauri android init", pnpm), "run: pnpm exec tauri android init");
        assert.equal(rewriteCommands("npm test", { name: "bun" }), "bun run test");
        assert.equal(rewriteCommands("npm run icon", { name: "yarn" }), "yarn run icon");
    });
    it("leaves publishing, global installs and remote npx untouched", () => {
        for (const text of ["npm publish -f", "npm login", "npm install -g npm@11", "npx --yes skills@latest add x", "npm install some-package"]) {
            assert.equal(rewriteCommands(text, { name: "bun" }), text);
        }
    });
    it("uses the right frozen flag for Yarn classic and Berry", () => {
        assert.equal(getCommands({ name: "yarn", yarnMajor: 1 }).frozen, "yarn install --frozen-lockfile");
        assert.equal(getCommands({ name: "yarn", yarnMajor: 4 }).frozen, "yarn install --immutable");
    });
});

describe("applyPackageManager on the real templates", () => {
    for (const template of templates) {
        // Yarn does not install peer dependencies: libraries are not supported with it (the CLI warns the user).
        for (const pm of managers.filter((m) => !(m === "yarn" && path.basename(template) === "lib"))) {
            it(`${path.basename(template)} → ${pm}`, () => {
                const dest = createProject(template, pm);
                try {
                    const files = walk(dest);
                    // VS Code setting (when the template has one)
                    const settings = path.join(dest, ".vscode", "settings.json");
                    if (fs.existsSync(settings)) {
                        assert.match(fs.readFileSync(settings, "utf8"), new RegExp(`"npm\\.packageManager":\\s*"${pm}"`));
                    }
                    // JSON files stay valid
                    for (const rel of ["package.json", "src-tauri/tauri.conf.json"]) {
                        const f = path.join(dest, rel);
                        if (fs.existsSync(f)) JSON.parse(fs.readFileSync(f, "utf8"));
                    }
                    const source = JSON.parse(fs.readFileSync(path.join(template, "package.json"), "utf8"));
                    const generated = JSON.parse(fs.readFileSync(path.join(dest, "package.json"), "utf8"));
                    const plainInteractiveFiction = ["interactive-fiction", "interactive-fiction-tauri"].includes(path.basename(template));
                    const expected = plainInteractiveFiction && pm === "yarn" ? "^5.0.1" : source.dependencies?.animejs;
                    assert.equal(generated.dependencies?.animejs, expected);
                    if (pm === "npm") return;
                    // no npm command left behind, except the allowed ones
                    for (const f of files.filter((f) => /\.(ya?ml|json|md|ts)$/.test(f) && !f.endsWith("bun.lock") && !f.endsWith(".gen.json"))) {
                        for (const line of fs.readFileSync(f, "utf8").split(/\r?\n/)) {
                            if (!/\bnpm (i|ci|run|test|install)\b|\bnpx tauri\b/.test(line)) continue;
                            assert.match(line, ALLOWED_NPM, `${path.relative(dest, f)}: ${line.trim()}`);
                        }
                    }
                    // every job that sets up Node also sets up pnpm/bun first
                    const setup = pm === "pnpm" ? /pnpm\/action-setup/ : pm === "bun" ? /oven-sh\/setup-bun/ : null;
                    const wfDir = path.join(dest, ".github", "workflows");
                    if (setup && fs.existsSync(wfDir)) {
                        for (const name of fs.readdirSync(wfDir)) {
                            const text = fs.readFileSync(path.join(wfDir, name), "utf8");
                            const nodeSteps = (text.match(/uses:\s*actions\/setup-node@/g) ?? []).length;
                            const pmSteps = (text.match(new RegExp(setup.source, "g")) ?? []).length;
                            assert.equal(pmSteps, nodeSteps, `${name}: one ${pm} setup per setup-node`);
                        }
                    }
                    // Yarn 2+ (the projects here are created with yarn 9.9.9) must not use Plug'n'Play
                    if (pm === "yarn") {
                        assert.match(fs.readFileSync(path.join(dest, ".yarnrc.yml"), "utf8"), /^nodeLinker: node-modules$/m);
                        assert.match(fs.readFileSync(path.join(dest, ".yarnrc.yml"), "utf8"), /^ {2}- "@drincs\/\*"$/m);
                    }
                    // pnpm installs a flat node_modules (preserveSymlinks, transitive imports)
                    if (pm === "pnpm") {
                        assert.match(fs.readFileSync(path.join(dest, ".npmrc"), "utf8"), /^node-linker=hoisted$/m);
                    }
                    if (pm === "pnpm" && JSON.parse(fs.readFileSync(path.join(dest, "package.json"), "utf8")).workspaces) {
                        assert.match(fs.readFileSync(path.join(dest, "pnpm-workspace.yaml"), "utf8"), /^packages:/);
                    }
                } finally {
                    fs.rmSync(dest, { recursive: true, force: true });
                }
            });
        }
    }
});

describe("applyPackageManager .yarnrc.yml", () => {
    const run = (ua, existing) => {
        const dest = fs.mkdtempSync(path.join(os.tmpdir(), "pixi-vn-yarnrc-"));
        try {
            fs.writeFileSync(path.join(dest, "package.json"), '{"name":"x","scripts":{"build":"vite build"}}');
            if (existing) fs.writeFileSync(path.join(dest, ".yarnrc.yml"), existing);
            applyPackageManager(dest, detectPackageManager(ua));
            const f = path.join(dest, ".yarnrc.yml");
            return fs.existsSync(f) ? fs.readFileSync(f, "utf8") : undefined;
        } finally {
            fs.rmSync(dest, { recursive: true, force: true });
        }
    };
    it("uses node_modules and exempts @drincs from the age gate with Yarn 2+", () =>
        assert.equal(run("yarn/4.5.0 npm/? node/v22"), 'nodeLinker: node-modules\nnpmPreapprovedPackages:\n  - "@drincs/*"\n'));
    it("is not written for Yarn classic or other managers", () => {
        assert.equal(run("yarn/1.22.22 npm/? node/v22"), undefined);
        assert.equal(run("pnpm/10.1.0 npm/? node/v22"), undefined);
    });
    it("keeps an existing .yarnrc.yml", () => assert.equal(run("yarn/4.5.0 npm/? node/v22", "nodeLinker: pnp\n"), "nodeLinker: pnp\n"));
});

describe("applyPackageManager .npmrc", () => {
    const run = (ua, existing) => {
        const dest = fs.mkdtempSync(path.join(os.tmpdir(), "pixi-vn-npmrc-"));
        try {
            fs.writeFileSync(path.join(dest, "package.json"), '{"name":"x","scripts":{"build":"vite build"}}');
            if (existing !== undefined) fs.writeFileSync(path.join(dest, ".npmrc"), existing);
            applyPackageManager(dest, detectPackageManager(ua));
            const f = path.join(dest, ".npmrc");
            return fs.existsSync(f) ? fs.readFileSync(f, "utf8") : undefined;
        } finally {
            fs.rmSync(dest, { recursive: true, force: true });
        }
    };
    const pnpm = "pnpm/10.1.0 npm/? node/v22";
    it("uses a hoisted node_modules with pnpm", () => assert.equal(run(pnpm), "node-linker=hoisted\n"));
    it("is not written for the other managers", () => {
        for (const ua of ["npm/11.0.0 node/v22", "yarn/4.5.0 npm/? node/v22", "bun/1.2.0 npm/? node/v22"]) {
            assert.equal(run(ua), undefined, ua);
        }
    });
    it("appends to an existing .npmrc and keeps an explicit node-linker", () => {
        assert.equal(run(pnpm, "save-exact=true"), "save-exact=true\nnode-linker=hoisted\n");
        assert.equal(run(pnpm, "node-linker=isolated\n"), "node-linker=isolated\n");
    });
});
