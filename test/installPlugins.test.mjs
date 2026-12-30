import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, it } from "node:test";
import { existsSync } from "node:fs";
import installPlugins from "../dist/steps/installPlugins.mjs";

const tempDirs = [];

function createProject(files) {
    const rootFolder = mkdtempSync(path.join(os.tmpdir(), "create-pixi-vn-plugin-test-"));
    tempDirs.push(rootFolder);
    for (const [relativePath, content] of Object.entries(files)) {
        const filePath = path.join(rootFolder, relativePath);
        mkdirSync(path.dirname(filePath), { recursive: true });
        writeFileSync(filePath, content);
    }
    return rootFolder;
}

function readProjectFile(rootFolder, relativePath) {
    return readFileSync(path.join(rootFolder, relativePath), "utf8");
}

afterEach(() => {
    for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("installPlugins", () => {
    it("adds Spine dependencies and setup to a React Ink project", () => {
        const root = createProject({
            "package.json": JSON.stringify({ dependencies: { zod: "^4.0.0" } }),
            "src/main.tsx": 'import "./style.css";\nimport { Game } from "@drincs/pixi-vn";\n',
            "vite.config.ts": 'manualChunks(id) {\n            if (id.includes("pixi.js")) return "pixi";\n        }',
            "src/content/ink/hashtag-commands.ts": 'import { HashtagCommands } from "@drincs/pixi-vn-ink";\n',
        });

        installPlugins({ rootFolder: root, plugins: [1] });

        const pkg = JSON.parse(readProjectFile(root, "package.json"));
        assert.equal(pkg.dependencies["@drincs/pixi-vn-spine"], "latest");
        assert.equal(pkg.dependencies.zod, "^4.0.0");
        assert.match(readProjectFile(root, "src/main.tsx"), /import "@drincs\/pixi-vn-spine";/);
        assert.match(readProjectFile(root, "vite.config.ts"), /if \(id\.includes\("@drincs\/pixi-vn-spine"\)\) return "spine";/);
        const ink = readProjectFile(root, "src/content/ink/hashtag-commands.ts");
        assert.match(ink, /createSpineHandler/);
        assert.match(ink, /createSpineHandler\(\);/);
    });

    it("adds Live2D setup and supports non-Ink TypeScript templates", () => {
        const root = createProject({
            "package.json": "{}",
            "src/main.ts": 'import { Game } from "@drincs/pixi-vn";\n',
            "vite.config.ts": 'manualChunks(id) {\n            if (id.includes("pixi.js")) return "pixi";\n        }',
        });

        installPlugins({ rootFolder: root, plugins: [0] });

        const pkg = JSON.parse(readProjectFile(root, "package.json"));
        assert.equal(pkg.dependencies["@drincs/pixi-vn-live2d"], "latest");
        const main = readProjectFile(root, "src/main.ts");
        assert.match(main, /import \{ extensions \} from "pixi.js";/);
        assert.match(main, /import \{ Live2DPlugin \} from "@drincs\/pixi-vn-live2d\/core";/);
        assert.match(main, /extensions\.add\(Live2DPlugin\);/);
        assert.match(readProjectFile(root, "vite.config.ts"), /return "live2d";/);
    });

    it("installs both plugins and is safe to run again", () => {
        const root = createProject({
            "package.json": "{}",
            "src/main.tsx": 'import { Game } from "@drincs/pixi-vn";\n',
            "vite.config.ts": 'manualChunks(id) {\n            if (id.includes("pixi.js")) return "pixi";\n        }',
            "src/content/ink/hashtag-commands.ts": 'import { HashtagCommands } from "@drincs/pixi-vn-ink";\n',
        });

        installPlugins({ rootFolder: root, plugins: [0, 1] });
        const files = ["package.json", "src/main.tsx", "vite.config.ts", "src/content/ink/hashtag-commands.ts"];
        const firstRun = files.map((file) => readProjectFile(root, file));
        installPlugins({ rootFolder: root, plugins: [0, 1] });

        assert.deepEqual(files.map((file) => readProjectFile(root, file)), firstRun);
        const pkg = JSON.parse(readProjectFile(root, "package.json"));
        assert.equal(pkg.dependencies["@drincs/pixi-vn-live2d"], "latest");
        assert.equal(pkg.dependencies["@drincs/pixi-vn-spine"], "latest");
    });

    it("adds Rigby2D with its peer dependency and Ink handler to a React Ink project", () => {
        const root = createProject({
            "package.json": JSON.stringify({ dependencies: { "@drincs/pixi-vn-ink": "latest" } }),
            "src/main.tsx": 'import "./style.css";\nimport { Game } from "@drincs/pixi-vn";\n',
            "vite.config.ts": 'manualChunks(id) {\n            if (id.includes("pixi.js")) return "pixi";\n        }',
            "src/content/ink/hashtag-commands.ts": 'import { HashtagCommands } from "@drincs/pixi-vn-ink";\n',
        });

        installPlugins({ rootFolder: root, plugins: [5] });

        const pkg = JSON.parse(readProjectFile(root, "package.json"));
        assert.equal(pkg.dependencies["@drincs/pixi-vn-rigby2d"], "latest");
        assert.equal(pkg.dependencies["@rigby2d/pixi-js"], "latest");
        assert.equal(pkg.dependencies.zod, "latest");
        assert.match(readProjectFile(root, "src/main.tsx"), /import "@drincs\/pixi-vn-rigby2d";/);
        assert.match(
            readProjectFile(root, "vite.config.ts"),
            /if \(id\.includes\("@drincs\/pixi-vn-rigby2d"\) \|\| id\.includes\("@rigby2d\/"\)\) return "rigby2d";\s+if \(id\.includes\("pixi\.js"\)\)/,
        );
        const ink = readProjectFile(root, "src/content/ink/hashtag-commands.ts");
        assert.match(ink, /import \{ createRigbyHandler \} from "@drincs\/pixi-vn-rigby2d\/ink";/);
        assert.match(ink, /createRigbyHandler\(\);/);
    });

    it("adds Rigby2D to a non-Ink project without zod and keeps existing versions", () => {
        const root = createProject({
            "package.json": JSON.stringify({ dependencies: { "@rigby2d/pixi-js": "^0.6.2" } }),
            "src/main.ts": 'import { Game } from "@drincs/pixi-vn";\n',
            "vite.config.ts": 'manualChunks(id) {\n            if (id.includes("pixi.js")) return "pixi";\n        }',
        });

        installPlugins({ rootFolder: root, plugins: [5] });

        const pkg = JSON.parse(readProjectFile(root, "package.json"));
        assert.equal(pkg.dependencies["@drincs/pixi-vn-rigby2d"], "latest");
        assert.equal(pkg.dependencies["@rigby2d/pixi-js"], "^0.6.2");
        assert.ok(!pkg.dependencies.zod);
        assert.match(readProjectFile(root, "src/main.ts"), /import "@drincs\/pixi-vn-rigby2d";/);
        assert.ok(!existsSync(path.join(root, "src/content/ink/hashtag-commands.ts")));
    });

    it("installs Rigby2D with Spine and Live2D and is safe to run again", () => {
        const root = createProject({
            "package.json": JSON.stringify({ dependencies: { "@drincs/pixi-vn-ink": "latest" } }),
            "src/main.tsx": 'import { Game } from "@drincs/pixi-vn";\n',
            "vite.config.ts": 'manualChunks(id) {\n            if (id.includes("pixi.js")) return "pixi";\n        }',
            "src/content/ink/hashtag-commands.ts": 'import { HashtagCommands } from "@drincs/pixi-vn-ink";\n',
        });

        installPlugins({ rootFolder: root, plugins: [5, 1, 0] });
        const files = ["package.json", "src/main.tsx", "vite.config.ts", "src/content/ink/hashtag-commands.ts"];
        const firstRun = files.map((file) => readProjectFile(root, file));
        installPlugins({ rootFolder: root, plugins: [5, 1, 0] });

        assert.deepEqual(files.map((file) => readProjectFile(root, file)), firstRun);
        const pkg = JSON.parse(readProjectFile(root, "package.json"));
        for (const dep of ["@drincs/pixi-vn-rigby2d", "@rigby2d/pixi-js", "@drincs/pixi-vn-spine", "@drincs/pixi-vn-live2d"]) {
            assert.equal(pkg.dependencies[dep], "latest");
        }
        const ink = readProjectFile(root, "src/content/ink/hashtag-commands.ts");
        assert.match(ink, /createRigbyHandler\(\);\s+createSpineHandler\(\);\s+createLive2DHandler\(\);/);
        assert.equal(ink.match(/createRigbyHandler\(\);/g).length, 1);
    });

    it("leaves the project untouched when no plugin is selected", () => {
        const root = createProject({ "package.json": '{"dependencies":{"zod":"^4.0.0"}}' });
        const before = readProjectFile(root, "package.json");

        installPlugins({ rootFolder: root, plugins: [] });

        assert.equal(readProjectFile(root, "package.json"), before);
    });
});

import addPlugins, { PLUGIN_IDS } from "../dist/steps/addPlugins.mjs";

describe("addPlugins (create-pixi-vn add)", () => {
    const files = () => ({
        "package.json": "{}",
        "src/main.ts": 'import { Game } from "@drincs/pixi-vn";\n',
        "vite.config.ts": 'manualChunks(id) {\n            if (id.includes("pixi.js")) return "pixi";\n        }',
    });

    it("exposes a command id for every plugin", () => {
        assert.deepEqual(Object.keys(PLUGIN_IDS).sort(), ["aseprite", "ink", "inventory", "live2d", "quest-system", "rigby2d", "spine2d", "time-system"]);
    });

    const timeSystem = PLUGIN_IDS["time-system"];
    const timeData = "src/content/time-data.ts";
    const clock = "src/components/game-clock.tsx";
    const inkTime = "src/content/ink/time-commands.ts";
    const hashtags = "src/content/ink/hashtag-commands.ts";
    const narration = "src/routes/game/narration.tsx";
    const menubar = "src/components/screens/narration/narration-menubar.tsx";
    const quickTools = "src/components/quick-tools.tsx";
    const nativeClock = "src/components/screens/navigation/time.tsx";
    const inventoryMenu = "src/components/menus/inventory-menu.tsx";
    const navigationTools = "src/components/screens/navigation/tools.tsx";
    function copyTimeTemplate(name, extraFiles = []) {
        const template = path.resolve("templates/react", name);
        const files = [
            "package.json", "src/main.tsx", "src/content/index.ts",
            "src/routes/__root.tsx", "vite.config.ts", "AGENTS.md", narration, ...extraFiles,
        ];
        return createProject(Object.fromEntries(files.map((file) => [file, readProjectFile(template, file)])));
    }

    for (const suffix of ["", "-ink", "-tauri", "-ink-tauri"]) {
        it(`adds Inventory to point-and-click${suffix} through create and add`, () => {
            for (const install of [installPlugins, addPlugins]) {
                const hasInk = suffix.includes("ink");
                const root = copyTimeTemplate(`point-and-click${suffix}`, [
                    navigationTools, ...(hasInk ? [hashtags] : []),
                ]);
                writeFileSync(path.join(root, "game-project.json"), "{}");
                install({ rootFolder: root, plugins: [PLUGIN_IDS.inventory] });
                const pkg = JSON.parse(readProjectFile(root, "package.json"));
                assert.equal(pkg.dependencies["@drincs/pixi-vn-inventory"], "latest");
                assert.match(readProjectFile(root, inventoryMenu), /inventory\.getMoney\(PLAYER_ID\)/);
                assert.match(readProjectFile(root, inventoryMenu), /inventory\.getItems\(PLAYER_ID\)/);
                assert.match(readProjectFile(root, inventoryMenu), /equipment\.equip\(PLAYER_ID, selected\.id\)/);
                assert.match(readProjectFile(root, "src/content/shops.ts"), /export const market = new ShopBaseModel\("market"/);
                assert.match(readProjectFile(root, "src/content/shops.ts"), /RegisteredShops\.add\(market\)/);
                assert.match(readProjectFile(root, "src/content/items.ts"), /RegisteredItems\.add\(apple, sword\)/);
                assert.match(readProjectFile(root, "src/content/inventories.ts"), /inventory\.define\("mc", \{/);
                assert.match(readProjectFile(root, navigationTools), /<InventoryBalance \/>\s+<InventoryTrigger button=\{ToolButton\} \/>\s+<ToolButton\s+ariaLabel=\{t\("map"\)\}/);
                assert.match(readProjectFile(root, "src/routes/__root.tsx"), /<InventoryMenu \/>\s+<MemoMenu \/>/);
                assert.match(readProjectFile(root, "vite.config.ts"), /vitePluginInventory\(\{ typeFilePath: "\.\/src\/inventory\.keys\.gen\.ts" \}\),/);
                if (hasInk) {
                    assert.ok(pkg.dependencies.zod || pkg.devDependencies.zod);
                    assert.match(readProjectFile(root, hashtags), /createInventoryHandler\(\{ customerId: "mc" \}\)/);
                    assert.match(readProjectFile(root, hashtags), /createNqtrHandler\(/);
                }
                if (install === addPlugins) {
                    assert.deepEqual(JSON.parse(readProjectFile(root, "game-project.json")).plugins, ["inventory"]);
                }
                const files = [navigationTools, inventoryMenu, "src/content/items.ts", "src/content/inventories.ts", "src/content/shops.ts", "src/routes/__root.tsx", "vite.config.ts"];
                const before = files.map((file) => readProjectFile(root, file));
                install({ rootFolder: root, plugins: [PLUGIN_IDS.inventory] });
                assert.deepEqual(files.map((file) => readProjectFile(root, file)), before);
            }
        });
        for (const [family, placement, entry] of [
            ["visual-novel", quickTools, /onClick=\{\(\) => setInventory\(true\)\}\s+>\s+\{t\("inventoryTitle", [^\n]+\s+<\/Button>\s+<Toggle\s/],
            ["interactive-fiction", menubar, /<\/MenubarMenu>\s+<Button [^\n]+setInventory\(true\)\}>\s+\{t\("inventoryTitle", [^\n]+\s+<\/Button>\s+<ThemeModeToggle /],
        ]) {
            it(`adds Inventory to ${family}${suffix} through create and add`, () => {
                for (const install of [installPlugins, addPlugins]) {
                    const hasInk = suffix.includes("ink");
                    const root = copyTimeTemplate(family + suffix, [placement, ...(hasInk ? [hashtags] : [])]);
                    writeFileSync(path.join(root, "game-project.json"), "{}");
                    install({ rootFolder: root, plugins: [PLUGIN_IDS.inventory] });
                    const source = readProjectFile(root, placement);
                    assert.match(source, entry);
                    assert.equal(source.split("const setInventory = useSetSearchParamState").length, 2);
                    assert.match(readProjectFile(root, "src/routes/__root.tsx"), /<InventoryMenu \/>\s+<OfflineAllert \/>/);
                    assert.match(readProjectFile(root, "vite.config.ts"), /vitePluginInventory\(\{ typeFilePath: "\.\/src\/inventory\.keys\.gen\.ts" \}\),\s+VitePWA\(/);
                    assert.match(readProjectFile(root, "src/content/inventories.ts"), /inventory\.define\("mc", \{/);
                    if (hasInk) assert.match(readProjectFile(root, hashtags), /createInventoryHandler\(\{ customerId: "mc" \}\)/);
                    const files = [placement, "src/routes/__root.tsx", "vite.config.ts"];
                    const before = files.map((file) => readProjectFile(root, file));
                    install({ rootFolder: root, plugins: [PLUGIN_IDS.inventory] });
                    assert.deepEqual(files.map((file) => readProjectFile(root, file)), before);
                }
            });
        }
        for (const [family, placement, mount] of [
            ["visual-novel", narration, "<GameClock />"],
            ["interactive-fiction", menubar, "<GameClock expandable />"],
        ]) {
            const name = family + suffix;
            it(`adds Time System to ${name} through create and add`, () => {
                for (const install of [installPlugins, addPlugins]) {
                    const hasInk = suffix.includes("ink");
                    const extra = [placement, ...(hasInk ? [hashtags] : [])];
                    const root = copyTimeTemplate(name, extra);
                    writeFileSync(path.join(root, "game-project.json"), "{}");
                    install({ rootFolder: root, plugins: [timeSystem] });
                    const pkg = JSON.parse(readProjectFile(root, "package.json"));
                    assert.equal(pkg.dependencies["@drincs/nqtr"], "latest");
                    assert.match(readProjectFile(root, timeData), /timeTracker\.initialize\(/);
                    assert.match(readProjectFile(root, clock), /import "@\/content\/time-data"/);
                    assert.ok(readProjectFile(root, placement).includes(mount));
                    if (hasInk) {
                        assert.match(readProjectFile(root, inkTime), /sections: \{ time: true \}/);
                        assert.ok(pkg.dependencies.zod || pkg.devDependencies.zod);
                    } else {
                        assert.equal(existsSync(path.join(root, inkTime)), false);
                    }
                    if (install === addPlugins) {
                        assert.deepEqual(JSON.parse(readProjectFile(root, "game-project.json")).plugins, ["time-system"]);
                    }
                    const customized = readProjectFile(root, timeData).replace("dayStartTime: 0", "dayStartTime: 8");
                    writeFileSync(path.join(root, timeData), customized);
                    install({ rootFolder: root, plugins: [timeSystem] });
                    assert.equal(readProjectFile(root, placement).split(mount).length, 2);
                    assert.equal(readProjectFile(root, timeData), customized);
                }
            });
        }
    }

    it("registers Inventory with Ink when Ink is added later", () => {
        const root = copyTimeTemplate("point-and-click", [navigationTools]);
        addPlugins({ rootFolder: root, plugins: [PLUGIN_IDS.inventory] });
        addPlugins({ rootFolder: root, plugins: [PLUGIN_IDS.ink] });
        assert.match(readProjectFile(root, hashtags), /createInventoryHandler\(\{ customerId: "mc" \}\)/);
        assert.equal(JSON.parse(readProjectFile(root, "package.json")).dependencies.zod, "latest");
    });

    it("preserves existing Inventory Vite and Ink configuration", () => {
        const root = copyTimeTemplate("point-and-click-ink", [navigationTools, hashtags]);
        const vite = "vite.config.ts";
        const customVite = 'import { vitePluginInventory } from "@drincs/pixi-vn-inventory/vite";\n'
            + readProjectFile(root, vite).replace("VitePWA(", "vitePluginInventory({ testing: false }),\n            VitePWA(");
        const customInk = readProjectFile(root, hashtags)
            + '\nimport { createInventoryHandler } from "@drincs/pixi-vn-inventory/ink";\ncreateInventoryHandler({ customerId: "alice" });\n';
        writeFileSync(path.join(root, vite), customVite);
        writeFileSync(path.join(root, hashtags), customInk);
        addPlugins({ rootFolder: root, plugins: [PLUGIN_IDS.inventory] });
        assert.equal(readProjectFile(root, vite), customVite);
        assert.equal(readProjectFile(root, hashtags), customInk);
    });

    it("does not add the Inventory examples next to existing items", () => {
        const root = copyTimeTemplate("point-and-click", [navigationTools]);
        const items = "src/content/items.ts";
        writeFileSync(path.join(root, items), "export {};\n");
        addPlugins({ rootFolder: root, plugins: [PLUGIN_IDS.inventory] });
        assert.equal(readProjectFile(root, items), "export {};\n");
        assert.equal(existsSync(path.join(root, "src/content/shops.ts")), false);
        assert.equal(existsSync(path.join(root, "src/content/inventories.ts")), false);
        assert.equal(existsSync(path.join(root, inventoryMenu)), true);
    });

    it("rejects Inventory on unsupported templates without updating the project", () => {
        const root = createProject({ "package.json": "{}", "vite.config.ts": "VitePWA({})", "src/main.tsx": "" });
        assert.throws(
            () => addPlugins({ rootFolder: root, plugins: [PLUGIN_IDS.inventory] }),
            /requires a Pixi’VN React game template/,
        );
        assert.equal(readProjectFile(root, "package.json"), "{}");
        assert.equal(existsSync(path.join(root, inventoryMenu)), false);
    });

    it("combines Inventory with quests and time in either order", () => {
        const plugins = [PLUGIN_IDS.inventory, PLUGIN_IDS["quest-system"], timeSystem];
        for (const [name, placement] of [["visual-novel", quickTools], ["interactive-fiction", menubar]]) {
            for (const order of [plugins, plugins.toReversed()]) {
                const root = copyTimeTemplate(name, [placement, "src/locales/en.json"]);
                for (const plugin of order) addPlugins({ rootFolder: root, plugins: [plugin] });
                assert.match(readProjectFile(root, placement), /setInventory\(true\)/);
                assert.match(readProjectFile(root, placement), /t\("quests"\)/);
                if (placement === menubar) {
                    const bar = readProjectFile(root, menubar);
                    assert.equal(bar.split("import { Button }").length, 2);
                    const clockAt = bar.indexOf("<GameClock expandable />");
                    assert.ok(bar.indexOf('t("quests")') < clockAt && bar.indexOf("setInventory(true)") < clockAt);
                }
                const route = readProjectFile(root, "src/routes/__root.tsx");
                assert.match(route, /<InventoryMenu \/>/);
                assert.match(route, /<MemoMenu \/>/);
            }
        }
    });

    it("keeps the existing Point & Click time setup", () => {
        const root = copyTimeTemplate("point-and-click-ink", [timeData, nativeClock, hashtags]);
        const original = [timeData, nativeClock, hashtags].map((file) => readProjectFile(root, file));
        const originalVersion = JSON.parse(readProjectFile(root, "package.json")).dependencies["@drincs/nqtr"];
        assert.ok(originalVersion);
        addPlugins({ rootFolder: root, plugins: [timeSystem] });
        assert.deepEqual([timeData, nativeClock, hashtags].map((file) => readProjectFile(root, file)), original);
        assert.equal(JSON.parse(readProjectFile(root, "package.json")).dependencies["@drincs/nqtr"], originalVersion);
        assert.equal(existsSync(path.join(root, inkTime)), false);
    });

    it("keeps quest and time Ink commands when combined in either order", () => {
        const quest = PLUGIN_IDS["quest-system"];
        for (const order of [[timeSystem, quest], [quest, timeSystem]]) {
            const root = copyTimeTemplate("interactive-fiction-ink", [menubar, hashtags, "src/locales/en.json"]);
            for (const plugin of order) addPlugins({ rootFolder: root, plugins: [plugin] });
            assert.match(readProjectFile(root, hashtags), /sections: \{ quest: true \}/);
            assert.match(readProjectFile(root, inkTime), /sections: \{ time: true \}/);
            const menu = readProjectFile(root, menubar);
            assert.match(menu, /<GameClock expandable \/>/);
            assert.match(menu, /t\("quests"\)/);
        }
    });

    it("registers time commands when Ink is added later", () => {
        const root = copyTimeTemplate("visual-novel");
        addPlugins({ rootFolder: root, plugins: [timeSystem] });
        addPlugins({ rootFolder: root, plugins: [PLUGIN_IDS.ink] });
        assert.match(readProjectFile(root, inkTime), /sections: \{ time: true \}/);
        assert.equal(JSON.parse(readProjectFile(root, "package.json")).dependencies.zod, "latest");
    });

    it("rejects a project with an unsupported clock placement without modifying it", () => {
        const root = createProject({ ...files(), "src/content/index.ts": "", [narration]: "export {};" });
        assert.throws(() => addPlugins({ rootFolder: root, plugins: [timeSystem] }), /clock placement/);
        assert.equal(readProjectFile(root, "package.json"), "{}");
        assert.equal(existsSync(path.join(root, timeData)), false);
    });

    it("adds Ink and Spine to a React template while preserving TypeScript narration", () => {
        const template = path.resolve("templates/react/visual-novel");
        const copied = [
            "package.json", "vite.config.ts", "src/main.tsx", "src/routes/__root.tsx",
            "src/content/index.ts", "src/content/labels/start.label.ts", "src/lib/i18n.ts", ".gitignore", ".assetpack.ts",
        ];
        const originals = Object.fromEntries(copied.map((file) => [file, readProjectFile(template, file)]));
        const root = createProject(originals);
        addPlugins({ rootFolder: root, plugins: [PLUGIN_IDS.spine2d, PLUGIN_IDS.ink] });
        const pkg = JSON.parse(readProjectFile(root, "package.json"));
        for (const dep of ["pixi-vn-ink", "pixi-vn-spine"]) {
            assert.equal(pkg.dependencies[`@drincs/${dep}`], "latest");
        }
        assert.ok(!pkg.dependencies.zod);
        assert.ok(!pkg.dependencies["@drincs/pixi-vn-json"]);
        assert.ok(!pkg.devDependencies["aseprite-converter"]);
        const assetpack = readProjectFile(root, ".assetpack.ts");
        assert.match(assetpack, /pipes: \[\n        skeleton\(\{ sources: \["dragonbones", "spriter"\] \}\),\n        \.\.\.pixiPipes/);
        assert.ok(!assetpack.includes("aseprite("));
        assert.equal(pkg.devDependencies["skeleton-converter"], "latest");
        assert.match(readProjectFile(root, "src/main.tsx"), /import "@drincs\/pixi-vn-spine"/);
        assert.match(readProjectFile(root, "vite.config.ts"), /vitePluginInk\(\{\s+animatorKit: true,[\s\S]*inkJsonOutputPattern:/);
        assert.match(readProjectFile(root, "src/routes/__root.tsx"), /await setupPixivnViteData\(\);\s+await setupInkHmrListener\(\);/);
        const handlers = "src/content/ink/hashtag-commands.ts";
        assert.match(readProjectFile(root, handlers), /addBaseHashtagCommands\(\{ bundleIds, assetAliasIds \}\)/);
        assert.match(readProjectFile(root, handlers), /createSpineHandler\(\);/);
        assert.match(readProjectFile(root, "src/lib/i18n.ts"), /await generateJsonInkTranslation\(/);
        assert.deepEqual(JSON.parse(readProjectFile(root, "src/assets/ink-manifest.gen.json")), []);
        assert.match(readProjectFile(root, ".gitignore"), /^public\/ink-json$/m);
        const sample = "ink/ink-example.ink";
        assert.match(readProjectFile(root, sample), /^=== ink_example ===$/m);
        assert.equal(readProjectFile(root, copied[5]), originals[copied[5]]);

        writeFileSync(path.join(root, sample), "=== ink_example ===\nMy own story.\n-> DONE\n");
        const checked = [...copied, handlers, sample];
        const before = checked.map((file) => readProjectFile(root, file));
        addPlugins({ rootFolder: root, plugins: [PLUGIN_IDS.ink] });
        assert.deepEqual(checked.map((file) => readProjectFile(root, file)), before);
    });

    it("adds Rigby2D and Ink to a React template with the Rigby handler before Spine", () => {
        const template = path.resolve("templates/react/visual-novel");
        const copied = [
            "package.json", "vite.config.ts", "src/main.tsx", "src/routes/__root.tsx",
            "src/content/index.ts", "src/lib/i18n.ts", ".gitignore", ".assetpack.ts",
        ];
        const root = createProject(Object.fromEntries(copied.map((file) => [file, readProjectFile(template, file)])));
        addPlugins({ rootFolder: root, plugins: [PLUGIN_IDS.spine2d, PLUGIN_IDS.rigby2d, PLUGIN_IDS.ink] });
        const pkg = JSON.parse(readProjectFile(root, "package.json"));
        for (const dep of ["@drincs/pixi-vn-ink", "@drincs/pixi-vn-rigby2d", "@rigby2d/pixi-js", "@drincs/pixi-vn-spine"]) {
            assert.ok(pkg.dependencies[dep], dep);
        }
        assert.ok(pkg.dependencies.zod);
        const main = readProjectFile(root, "src/main.tsx");
        assert.match(main, /import "@drincs\/pixi-vn-rigby2d";/);
        const handlers = readProjectFile(root, "src/content/ink/hashtag-commands.ts");
        assert.match(handlers, /addBaseHashtagCommands\([^)]*\);\s+createRigbyHandler\(\);\s+createSpineHandler\(\);/);
    });

    it("adds Rigby2D through the add command and removes .back files", () => {
        const root = createProject(files());
        addPlugins({ rootFolder: root, plugins: [PLUGIN_IDS.rigby2d] });
        const pkg = JSON.parse(readProjectFile(root, "package.json"));
        assert.equal(pkg.dependencies["@drincs/pixi-vn-rigby2d"], "latest");
        assert.equal(pkg.dependencies["@rigby2d/pixi-js"], "latest");
        assert.match(readProjectFile(root, "src/main.ts"), /import "@drincs\/pixi-vn-rigby2d";/);
        assert.match(readProjectFile(root, "vite.config.ts"), /return "rigby2d";/);
        assert.ok(!existsSync(path.join(root, "package.json.back")));
    });

    it("rejects Ink on unsupported projects without writing changes", () => {
        const root = createProject(files());
        assert.throws(() => addPlugins({ rootFolder: root, plugins: [PLUGIN_IDS.ink] }), /Ink requires/);
        assert.equal(readProjectFile(root, "package.json"), "{}");
        assert.ok(!existsSync(path.join(root, "ink")));
    });

    it("applies plugins and removes .back files", () => {
        const root = createProject(files());
        addPlugins({ rootFolder: root, plugins: [PLUGIN_IDS.spine2d, PLUGIN_IDS.live2d] });
        const pkg = JSON.parse(readProjectFile(root, "package.json"));
        assert.equal(pkg.dependencies["@drincs/pixi-vn-spine"], "latest");
        assert.equal(pkg.dependencies["@drincs/pixi-vn-live2d"], "latest");
        assert.ok(!existsSync(path.join(root, "package.json.back")));
        assert.ok(!existsSync(path.join(root, "src/main.ts.back")));
    });

    it("preserves existing lockfiles and creates none when a project has no lockfile", () => {
        const locks = ["package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml", "yarn.lock", "bun.lock", "bun.lockb"];
        const contents = Buffer.from([0, 255, 13, 10]);
        const existing = createProject({ ...files(), ...Object.fromEntries(locks.map((file) => [file, contents])) });
        const empty = createProject(files());
        for (const rootFolder of [existing, empty]) {
            addPlugins({ rootFolder, plugins: [PLUGIN_IDS.spine2d] });
        }
        for (const file of locks) {
            assert.deepEqual(readFileSync(path.join(existing, file)), contents);
            assert.ok(!existsSync(path.join(empty, file)));
        }
    });

    it("leaves the project untouched when the dry run fails", () => {
        const f = files();
        f["vite.config.ts"] = "export default {};";
        const root = createProject(f);
        assert.throws(() => addPlugins({ rootFolder: root, plugins: [PLUGIN_IDS.spine2d] }));
        assert.equal(readProjectFile(root, "package.json"), "{}");
        assert.ok(!existsSync(path.join(root, "package.json.back")));
    });

    it("fails on a folder that is not a project", () => {
        const root = createProject({ "a.txt": "x" });
        assert.throws(() => addPlugins({ rootFolder: root, plugins: [PLUGIN_IDS.spine2d] }));
    });

    it("adds the Aseprite AssetPack plugin only when @assetpack/core is installed", () => {
        const config = 'import { pixiPipes } from "@assetpack/core/pixi";\n\nexport default {\n    pipes: [\n        ...pixiPipes(),\n    ],\n};\n';
        const withCore = createProject({
            "package.json": JSON.stringify({ devDependencies: { "@assetpack/core": "^1.7.0" } }),
            ".assetpack.ts": config,
        });
        installPlugins({ rootFolder: withCore, plugins: [] });
        installPlugins({ rootFolder: withCore, plugins: [] });
        const updated = readProjectFile(withCore, ".assetpack.ts");
        assert.match(updated, /import \{ aseprite \} from "aseprite-converter\/assetpack";/);
        assert.equal(updated.match(/aseprite\(\)/g).length, 1);
        assert.match(updated, /pipes: \[\n        aseprite\(\),\n        \.\.\.pixiPipes\(\)/);
        const pkg = JSON.parse(readProjectFile(withCore, "package.json"));
        assert.equal(pkg.devDependencies["aseprite-converter"], "latest");

        const withoutCore = createProject({
            "package.json": JSON.stringify({ dependencies: {} }),
            ".assetpack.ts": config,
        });
        installPlugins({ rootFolder: withoutCore, plugins: [] });
        assert.equal(readProjectFile(withoutCore, ".assetpack.ts"), config);
        assert.equal(readProjectFile(withoutCore, "package.json").includes("aseprite"), false);
    });

    it("migrates the deprecated Aseprite plugin to aseprite-converter", () => {
        const root = createProject({
            "package.json": JSON.stringify({ devDependencies: { "@assetpack/core": "^1.7.0", "@drincs/assetpack-plugin-aseprite": "latest" } }),
            ".assetpack.ts": 'import { aseprite } from "@drincs/assetpack-plugin-aseprite";\nexport default { pipes: [aseprite(), ...pixiPipes()] };\n',
        });
        installPlugins({ rootFolder: root, plugins: [] });
        const cfg = readProjectFile(root, ".assetpack.ts");
        assert.match(cfg, /from "aseprite-converter\/assetpack"/);
        assert.equal(cfg.includes("assetpack-plugin-aseprite"), false);
        assert.equal(cfg.match(/aseprite\(\)/g).length, 1);
        const pkg = JSON.parse(readProjectFile(root, "package.json"));
        assert.equal(pkg.devDependencies["aseprite-converter"], "latest");
        assert.equal(pkg.devDependencies["@drincs/assetpack-plugin-aseprite"], undefined);
    });

    for (const [variant, importLine, binding] of [
        ["single quotes", "import { aseprite } from '@drincs/assetpack-plugin-aseprite';", "aseprite"],
        ["compact import", 'import{aseprite}from"@drincs/assetpack-plugin-aseprite"', "aseprite"],
        ["aliased import", "import {\n    aseprite as pixels,\n} from '@drincs/assetpack-plugin-aseprite'", "pixels"],
    ]) {
        it(`migrates Aseprite through add with ${variant}`, async () => {
            const { addPlugins, PLUGIN_IDS } = await import("../dist/steps/addPlugins.mjs");
            const config = `import { pixiPipes } from "@assetpack/core/pixi";\n${importLine}\nexport default { pipes: [...pixiPipes(), ${binding}({ maxTextureSize: 1024 })] };\n`;
            const root = createProject({
                "src/main.tsx": "",
                "package.json": JSON.stringify({ devDependencies: { "@assetpack/core": "^1.7.0", "@drincs/assetpack-plugin-aseprite": "latest" } }),
                ".assetpack.ts": config,
            });
            const options = { rootFolder: root, plugins: [PLUGIN_IDS.aseprite] };
            addPlugins(options);
            addPlugins(options);
            assert.equal(readProjectFile(root, ".assetpack.ts"), config.replace("@drincs/assetpack-plugin-aseprite", "aseprite-converter/assetpack"));
            assert.deepEqual(JSON.parse(readProjectFile(root, "package.json")).devDependencies, {
                "@assetpack/core": "^1.7.0",
                "aseprite-converter": "latest",
            });
        });
    }

    for (const [variant, imports] of [
        ["stale import", "import * as pixels from '@drincs/assetpack-plugin-aseprite'"],
        ["duplicate import", 'import { aseprite } from "@drincs/assetpack-plugin-aseprite";\nimport { aseprite } from "aseprite-converter/assetpack";'],
    ]) {
        it(`rejects a ${variant} during the Aseprite dry run`, async () => {
            const { addPlugins, PLUGIN_IDS } = await import("../dist/steps/addPlugins.mjs");
            const files = {
                "src/main.tsx": "",
                "package.json": JSON.stringify({ devDependencies: { "@assetpack/core": "^1.7.0", "@drincs/assetpack-plugin-aseprite": "latest" } }),
                ".assetpack.ts": `${imports}\nexport default { pipes: [aseprite()] };\n`,
            };
            const root = createProject(files);
            assert.throws(() => addPlugins({ rootFolder: root, plugins: [PLUGIN_IDS.aseprite] }), /could not update \.assetpack\.ts/);
            for (const [file, original] of Object.entries(files)) {
                assert.equal(readProjectFile(root, file), original);
                assert.equal(existsSync(path.join(root, `${file}.back`)), false);
            }
        });
    }

    it("adds skeleton-converter with Spine or Rigby2D, leaving .ase/.aseprite to aseprite()", () => {
        const config = 'import { pixiPipes } from "@assetpack/core/pixi";\n\nexport default {\n    pipes: [\n        ...pixiPipes(),\n    ],\n};\n';
        for (const plugin of [1, 5]) {
            const root = createProject({
                "package.json": JSON.stringify({ devDependencies: { "@assetpack/core": "^1.7.0" } }),
                ".assetpack.ts": config,
            });
            installPlugins({ rootFolder: root, plugins: [plugin] });
            installPlugins({ rootFolder: root, plugins: [plugin] });
            const cfg = readProjectFile(root, ".assetpack.ts");
            assert.match(cfg, /import \{ skeleton \} from "skeleton-converter\/assetpack";/);
            assert.equal(cfg.match(/skeleton\(/g).length, 1);
            assert.match(cfg, /skeleton\(\{ sources: \["dragonbones", "spriter"\] \}\)/);
            assert.equal(cfg.match(/aseprite\(\)/g).length, 1);
            assert.equal(JSON.parse(readProjectFile(root, "package.json")).devDependencies["skeleton-converter"], "latest");
        }
        // no AssetPack: nothing to configure
        const plain = createProject({ "package.json": JSON.stringify({ dependencies: {} }), ".assetpack.ts": config });
        installPlugins({ rootFolder: plain, plugins: [1] });
        assert.equal(readProjectFile(plain, ".assetpack.ts"), config);
        assert.equal(readProjectFile(plain, "package.json").includes("skeleton-converter"), false);
        // other plugins don't add it
        const live = createProject({ "package.json": JSON.stringify({ devDependencies: { "@assetpack/core": "^1" } }), ".assetpack.ts": config });
        installPlugins({ rootFolder: live, plugins: [0] });
        assert.equal(readProjectFile(live, ".assetpack.ts").includes("skeleton("), false);
    });

    it("adds Aseprite to inline pipes arrays", () => {
        const root = createProject({
            "package.json": JSON.stringify({ devDependencies: { "@assetpack/core": "^1.7.0" } }),
            ".assetpack.ts": 'import { pixiPipes } from "@assetpack/core/pixi";\nexport default { pipes: [...pixiPipes()] };\n',
        });
        installPlugins({ rootFolder: root, plugins: [] });
        assert.match(readProjectFile(root, ".assetpack.ts"), /pipes: \[aseprite\(\), \.\.\.pixiPipes\(\)\]/);
    });

    it("installs Aseprite explicitly and fails without @assetpack/core", async () => {
        const { addPlugins } = await import("../dist/steps/addPlugins.mjs");
        const files = {
            "src/main.tsx": 'import "./style.css";\n',
            ".assetpack.ts": 'export default {\n    pipes: [\n        ...pixiPipes(),\n    ],\n};\n',
        };
        const ok = createProject({
            ...files,
            "package.json": JSON.stringify({ devDependencies: { "@assetpack/core": "^1.7.0" } }),
        });
        addPlugins({ rootFolder: ok, plugins: [3] });
        assert.match(readProjectFile(ok, ".assetpack.ts"), /aseprite\(\),/);
        assert.equal(JSON.parse(readProjectFile(ok, "package.json")).devDependencies["aseprite-converter"], "latest");

        const ko = createProject({ ...files, "package.json": JSON.stringify({ dependencies: {} }) });
        assert.throws(() => addPlugins({ rootFolder: ko, plugins: [3] }), /@assetpack\/core/);
        assert.equal(readProjectFile(ko, ".assetpack.ts"), files[".assetpack.ts"]);
    });
});
