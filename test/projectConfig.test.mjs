import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, it } from "node:test";
import addPlugins, { PLUGIN_IDS, pluginIdsOf } from "../dist/steps/addPlugins.mjs";
import {
    PROJECT_CONFIG_FILE,
    createProjectConfig,
    readProjectConfig,
    updateProjectConfig,
    writeProjectConfig,
} from "../dist/utils/projectConfig.mjs";

const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const tempDirs = [];

function createProject(files) {
    const rootFolder = mkdtempSync(path.join(os.tmpdir(), "create-pixi-vn-config-test-"));
    tempDirs.push(rootFolder);
    for (const [file, content] of Object.entries(files)) {
        mkdirSync(path.dirname(path.join(rootFolder, file)), { recursive: true });
        writeFileSync(path.join(rootFolder, file), content);
    }
    return rootFolder;
}

afterEach(() => {
    for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

// Enum values, as in src/enum.
const VisualNovel = 0, Library = 4, React = 0, Ink = 0, Typescript = 2, Roves = 0, Tauri = 1;

describe("game-project.json", () => {
    it("describes the choices of a React template, without shadcn/ui settings", () => {
        const config = createProjectConfig({
            template: "templates/react/visual-novel-ink-tauri",
            gameType: VisualNovel,
            UIFramework: React,
            narrativeLanguage: Ink,
            engine: Tauri,
            plugins: ["rigby2d", "aseprite"],
        });
        assert.deepEqual(config, {
            version,
            template: "react/visual-novel-ink-tauri",
            gameType: "visual-novel",
            ui: "react",
            narrativeLanguage: "ink",
            engine: "tauri",
            plugins: ["rigby2d", "aseprite"],
        });
    });

    it("records Roves and is not created for non-React templates", () => {
        const roves = createProjectConfig({
            template: "templates/react/visual-novel",
            gameType: VisualNovel,
            UIFramework: React,
            narrativeLanguage: Typescript,
            engine: Roves,
            plugins: [],
        });
        assert.equal(roves.engine, "roves");
        assert.equal(createProjectConfig({ template: "templates/lib", gameType: Library, plugins: [] }), undefined);
    });

    it("lists plugin ids in the order of the add command", () => {
        assert.deepEqual(
            pluginIdsOf([PLUGIN_IDS.live2d, PLUGIN_IDS.ink, PLUGIN_IDS.rigby2d, PLUGIN_IDS["quest-system"], PLUGIN_IDS["time-system"], PLUGIN_IDS.inventory]),
            ["quest-system", "time-system", "inventory", "rigby2d", "live2d", "ink"],
        );
    });

    it("merges plugins without duplicates, and does nothing without the file", () => {
        const root = createProject({ "package.json": "{}" });
        updateProjectConfig(root, { plugins: ["spine2d"] });
        assert.equal(existsSync(path.join(root, PROJECT_CONFIG_FILE)), false);

        writeProjectConfig(root, { version, template: "react/visual-novel", plugins: ["spine2d"] });
        updateProjectConfig(root, { plugins: ["rigby2d", "spine2d"], order: Object.keys(PLUGIN_IDS) });
        const config = readProjectConfig(root);
        assert.deepEqual(config.plugins, ["rigby2d", "spine2d"]);
        assert.equal("agentSkills" in config, false);
    });

    it("is updated by the add command when it exists", () => {
        const files = {
            "package.json": "{}",
            "src/main.ts": 'import { Game } from "@drincs/pixi-vn";\n',
            "vite.config.ts": 'manualChunks(id) {\n            if (id.includes("pixi.js")) return "pixi";\n        }',
        };
        const withConfig = createProject(files);
        writeProjectConfig(withConfig, { version, template: "react/visual-novel", plugins: ["aseprite"] });
        addPlugins({ rootFolder: withConfig, plugins: [PLUGIN_IDS.live2d, PLUGIN_IDS.rigby2d] });
        const config = readProjectConfig(withConfig);
        assert.deepEqual(config.plugins, ["rigby2d", "live2d", "aseprite"]);
        assert.equal(existsSync(path.join(withConfig, `${PROJECT_CONFIG_FILE}.back`)), false);

        const withoutConfig = createProject(files);
        addPlugins({ rootFolder: withoutConfig, plugins: [PLUGIN_IDS.rigby2d] });
        assert.equal(existsSync(path.join(withoutConfig, PROJECT_CONFIG_FILE)), false);
    });

    it("is left untouched when the add command fails", () => {
        const root = createProject({ "package.json": "{}", "src/main.ts": "", "vite.config.ts": "export default {};" });
        writeProjectConfig(root, { version, template: "react/visual-novel", plugins: [] });
        const before = readFileSync(path.join(root, PROJECT_CONFIG_FILE), "utf8");
        assert.throws(() => addPlugins({ rootFolder: root, plugins: [PLUGIN_IDS.spine2d] }));
        assert.equal(readFileSync(path.join(root, PROJECT_CONFIG_FILE), "utf8"), before);
    });
});
