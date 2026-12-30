import fs from "node:fs";
import path from "node:path";
import PluginEnum from "../enum/PluginEnum";
import installQuestSystem from "./installQuestSystem";
import { hasTimeSystem, installTimeSystem, installTimeInkCommands } from "./installTimeSystem";
import { installInventory, inventoryInkRegistration } from "./installInventory";

type PluginConfig = {
    dependency: string;
    /** Peer dependencies the project must install next to `dependency`. */
    extraDependencies?: string[];
    /** Dependencies needed only by the Ink entry point, added when the project uses Ink. */
    inkDependencies?: string[];
    mainImports: string[];
    hashtagImport: string;
    hashtagCall: string;
    /** Vite `manualChunks` rule, inserted before the `pixi.js` chunk rule. */
    manualChunk: string;
};

export const PLUGINS: Record<PluginEnum, PluginConfig> = {
    [PluginEnum.Inventory]: {
        dependency: "@drincs/pixi-vn-inventory",
        inkDependencies: ["zod"],
        mainImports: [],
        hashtagImport: 'import { createInventoryHandler } from "@drincs/pixi-vn-inventory/ink";',
        hashtagCall: 'createInventoryHandler({ customerId: "mc" });',
        manualChunk: "",
    },
    [PluginEnum.Ink]: {
        dependency: "@drincs/pixi-vn-ink",
        mainImports: [],
        hashtagImport: "",
        hashtagCall: "",
        manualChunk: "",
    },
    [PluginEnum.QuestSystem]: {
        dependency: "@drincs/nqtr",
        mainImports: [],
        hashtagImport: "",
        hashtagCall: "",
        manualChunk: `if (id.includes("@drincs/nqtr")) return "nqtr";`,
    },
    [PluginEnum.TimeSystem]: {
        dependency: "@drincs/nqtr",
        inkDependencies: ["zod"],
        mainImports: [],
        hashtagImport: "",
        hashtagCall: "",
        manualChunk: `if (id.includes("@drincs/nqtr")) return "nqtr";`,
    },
    [PluginEnum.Spine2D]: {
        dependency: "@drincs/pixi-vn-spine",
        mainImports: [`import "@drincs/pixi-vn-spine";`],
        hashtagImport: `import { createSpineHandler } from "@drincs/pixi-vn-spine/ink";`,
        hashtagCall: "createSpineHandler();",
        manualChunk: `if (id.includes("@drincs/pixi-vn-spine")) return "spine";`,
    },
    [PluginEnum.Rigby2D]: {
        dependency: "@drincs/pixi-vn-rigby2d",
        extraDependencies: ["@rigby2d/pixi-js"],
        inkDependencies: ["zod"],
        mainImports: [`import "@drincs/pixi-vn-rigby2d";`],
        hashtagImport: `import { createRigbyHandler } from "@drincs/pixi-vn-rigby2d/ink";`,
        hashtagCall: "createRigbyHandler();",
        manualChunk: `if (id.includes("@drincs/pixi-vn-rigby2d") || id.includes("@rigby2d/")) return "rigby2d";`,
    },
    // Build-time AssetPack plugin: handled by `installAseprite`, no main/vite/ink changes.
    [PluginEnum.Aseprite]: {
        dependency: "aseprite-converter",
        mainImports: [],
        hashtagImport: "",
        hashtagCall: "",
        manualChunk: "",
    },
    [PluginEnum.Live2D]: {
        dependency: "@drincs/pixi-vn-live2d",
        mainImports: [
            `import { extensions } from "pixi.js";`,
            `import { Live2DPlugin } from "@drincs/pixi-vn-live2d/core";`,
            "extensions.add(Live2DPlugin);",
        ],
        hashtagImport: `import { createLive2DHandler } from "@drincs/pixi-vn-live2d/ink";`,
        hashtagCall: "createLive2DHandler();",
        manualChunk: `if (id.includes("@drincs/pixi-vn-live2d")) return "live2d";`,
    },
};

const IMPORT_END = /^(import\s.*["'][^"']+["'];?|\}\s*from\s+["'][^"']+["'];?)\s*$/;

/** Inserts `lines` after the last import statement (or at the top if none). */
function insertAfterImports(content: string, imports: string[], statements: string[] = []) {
    const lines = content.split("\n");
    let last = -1;
    lines.forEach((line, i) => {
        if (IMPORT_END.test(line)) last = i;
    });
    const newImports = imports.filter((l) => !content.includes(l));
    const newStatements = statements.filter((l) => !content.includes(l));
    const toInsert = [...newImports, ...(newStatements.length ? ["", ...newStatements] : [])];
    if (toInsert.length === 0) return content;
    lines.splice(last + 1, 0, ...toInsert);
    return lines.join("\n");
}

/** Plugins with Ink hashtag commands, in the order their handlers are registered. */
const INK_HANDLER_PLUGINS = [PluginEnum.Rigby2D, PluginEnum.Spine2D, PluginEnum.Live2D, PluginEnum.Inventory];

const ASEPRITE_DEPENDENCY = "aseprite-converter";
const LEGACY_ASEPRITE_DEPENDENCY = "@drincs/assetpack-plugin-aseprite";
const INK_LISTENER_IMPORT = 'import { setupInkHmrListener } from "@drincs/pixi-vn-ink/vite-listener";';
const INK_VITE_IMPORT = 'import { vitePluginInk } from "@drincs/pixi-vn-ink/vite";';
const INK_LISTENER_CALL = "await setupInkHmrListener();";
const INK_EXAMPLE = "ink/ink-example.ink";
const INK_HASHTAGS = "src/content/ink/hashtag-commands.ts";
const INK_MANIFEST = "src/assets/ink-manifest.gen.json";

function installInk(rootFolder: string) {
    const read = (file: string) => fs.readFileSync(path.join(rootFolder, file), "utf-8");
    const write = (file: string, content: string) => fs.writeFileSync(path.join(rootFolder, file), content);
    const exists = (file: string) => fs.existsSync(path.join(rootFolder, file));
    const viteFile = "vite.config.ts";
    const routeFile = "src/routes/__root.tsx";
    if (!exists(viteFile) || !exists(routeFile) || !exists("src/content/index.ts")) {
        throw new Error("Ink requires a Pixi’VN React template with a Vite config, root route and content registry");
    }

    let vite = read(viteFile);
    if (!vite.includes("vitePluginInk(")) {
        const pluginAnchor = /^([ \t]+)VitePWA\(/m;
        if (!vite.includes("vitePluginPixivn(") || !pluginAnchor.test(vite)) {
            throw new Error("could not locate the Pixi’VN plugin list in vite.config.ts");
        }
        vite = vite.replace(pluginAnchor, (_, indent: string) => {
            const options = [
                ...(vite.includes("@animatorkit/editor/vite") ? ["animatorKit: true,"] : []),
                'inkGlob: "./ink/**/*.ink",',
                'inkJsonOutputPattern: "./public/ink-json/[path][name].gen.json",',
                `inkJsonManifestPath: "./${INK_MANIFEST}",`,
            ];
            return `${indent}vitePluginInk({\n${options.map((line) => `${indent}    ${line}\n`).join("")}${indent}}),\n${indent}VitePWA(`;
        });
        write(viteFile, insertAfterImports(vite, [INK_VITE_IMPORT]));
    }

    const route = read(routeFile);
    if (!route.includes(INK_LISTENER_CALL)) {
        const setup = /^([ \t]*)await setupPixivnViteData\(\);/m;
        if (!setup.test(route)) throw new Error("could not locate Pixi’VN initialization in the root route");
        const updated = route.replace(setup, (line, indent) => `${line}\n${indent}${INK_LISTENER_CALL}`);
        write(routeFile, insertAfterImports(updated, [INK_LISTENER_IMPORT]));
    }

    if (!exists(INK_HASHTAGS)) {
        fs.mkdirSync(path.join(rootFolder, path.dirname(INK_HASHTAGS)), { recursive: true });
        write(INK_HASHTAGS, [
            'import { assetAliasIds, bundleIds } from "@/pixi-vn.keys.gen";',
            'import { addBaseHashtagCommands } from "@drincs/pixi-vn-ink";',
            "",
            "addBaseHashtagCommands({ bundleIds, assetAliasIds });",
            "",
        ].join("\n"));
    }
    const i18nFile = "src/lib/i18n.ts";
    if (vite.includes(`"./${INK_MANIFEST}"`) && !exists(INK_MANIFEST)) {
        fs.mkdirSync(path.join(rootFolder, path.dirname(INK_MANIFEST)), { recursive: true });
        write(INK_MANIFEST, "[]\n");
    }
    if (exists(i18nFile) && vite.includes(`"./${INK_MANIFEST}"`)) {
        const i18n = read(i18nFile);
        const resource = "const data = await getLocalesResource(lng);";
        if (!i18n.includes("generateJsonInkTranslation") && i18n.includes(resource)) {
            const updated = i18n.replace(resource, [
                "const data = { ...await getLocalesResource(lng) };",
                "delete data.default;",
                "data.narration = { ...data.narration };",
                'const { default: inkFiles } = await import("@/assets/ink-manifest.gen.json");',
                "for (const file of inkFiles) {",
                "    const response = await fetch(file);",
                "    if (!response.ok) throw new Error(`Could not load Ink translations from ${file}`);",
                "    await generateJsonInkTranslation(await response.json(), data.narration);",
                "}",
            ].join("\n    "));
            write(i18nFile, insertAfterImports(updated, [
                'import { generateJsonInkTranslation } from "@drincs/pixi-vn-ink";',
            ]));
        }
    }
    if (!exists(INK_EXAMPLE)) {
        fs.mkdirSync(path.join(rootFolder, path.dirname(INK_EXAMPLE)), { recursive: true });
        write(INK_EXAMPLE, "// Call this knot from TypeScript with narration.call(\"ink_example\", props).\n=== ink_example ===\nHello from Ink!\n* [Continue]\n  Ink and TypeScript can share the same story.\n  -> DONE\n");
    }
    const ignore = exists(".gitignore") ? read(".gitignore") : "";
    if (!ignore.split(/\r?\n/).includes("public/ink-json")) {
        write(".gitignore", `${ignore.trimEnd()}${ignore.trimEnd() ? "\n" : ""}public/ink-json\n`);
    }
}

export function verifyInk(rootFolder: string) {
    const includes = (file: string, value: string) => {
        if (!fs.readFileSync(path.join(rootFolder, file), "utf-8").includes(value)) {
            throw new Error(`could not configure Ink in ${file}`);
        }
    };
    includes("vite.config.ts", "vitePluginInk(");
    includes("src/routes/__root.tsx", INK_LISTENER_CALL);
    for (const file of [INK_HASHTAGS, INK_EXAMPLE]) {
        if (!fs.statSync(path.join(rootFolder, file)).isFile()) throw new Error(`could not add ${file}`);
    }
}
const ASEPRITE_MODULE = `${ASEPRITE_DEPENDENCY}/assetpack`;
const ASEPRITE_IMPORT = `import { aseprite } from "${ASEPRITE_MODULE}";`;
const ASEPRITE_CONFIG_ERROR = "could not update .assetpack.ts: expected one Aseprite import and a call to its binding";

function asepriteBinding(content: string) {
    const imports = [...content.matchAll(/\bimport\s*\{([^}]*)\}\s*from\s*(["'])([^"']+)\2/g)];
    const bindings = imports
        .filter(([, , , module]) => module === ASEPRITE_MODULE)
        .flatMap(([, names]) => names.split(","))
        .map((name) => name.trim().match(/^aseprite(?:\s+as\s+([\w$]+))?$/))
        .filter((match) => match !== null);
    if (bindings.length !== 1) return undefined;
    return bindings[0][1] ?? "aseprite";
}

function hasAsepritePipe(content: string, binding: string) {
    const escaped = binding.replace(/\$/g, "\\$");
    return new RegExp(`(?<![\\w$])${escaped}\\s*\\(`).test(content);
}

function hasValidAsepriteConfig(content: string) {
    const binding = asepriteBinding(content);
    return binding !== undefined
        && !/\b(?:from|import|require)\s*\(?\s*["']@drincs\/assetpack-plugin-aseprite(?:\/[^"']*)?["']/.test(content)
        && hasAsepritePipe(content, binding);
}

export function verifyAseprite(rootFolder: string) {
    const configPath = path.join(rootFolder, ".assetpack.ts");
    if (!fs.existsSync(configPath) || !hasValidAsepriteConfig(fs.readFileSync(configPath, "utf-8"))) {
        throw new Error(ASEPRITE_CONFIG_ERROR);
    }
}

/**
 * Optional AssetPack plugin converting `.aseprite`, `.ase` and `.pxo` files into
 * AnimatedSprite-ready assets. Applied only when `@assetpack/core` is already installed.
 */
export function installAseprite(rootFolder: string, { required = false } = {}) {
    const fail = (reason: string) => {
        if (required) throw new Error(reason);
    };
    const pkgPath = path.join(rootFolder, "package.json");
    const configPath = path.join(rootFolder, ".assetpack.ts");
    if (!fs.existsSync(pkgPath) || !fs.existsSync(configPath)) return fail(".assetpack.ts not found");
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
    if (!pkg.dependencies?.["@assetpack/core"] && !pkg.devDependencies?.["@assetpack/core"]) {
        return fail("@assetpack/core is not installed in this project");
    }

    const original = fs.readFileSync(configPath, "utf-8");
    let content = original.replace(
        /(\bimport\s*\{[^}]*\}\s*from\s*)(["'])@drincs\/assetpack-plugin-aseprite\2/g,
        (_, prefix, quote) => `${prefix}${quote}${ASEPRITE_MODULE}${quote}`,
    );
    if (content === original) {
        if (!asepriteBinding(content)) content = insertAfterImports(content, [ASEPRITE_IMPORT]);
        const binding = asepriteBinding(content);
        if (binding && !hasAsepritePipe(content, binding)) {
            if (!/pipes:\s*\[/.test(content)) return fail("`pipes: [` not found in .assetpack.ts");
            // Match the indentation of the next pipe in multiline configs.
            const pipe = `${binding}(),`;
            content = content.replace(/^([ \t]*)pipes:\s*\[[ \t]*(\r?\n)([ \t]*)/m, (_, indent, eol, inner) => `${indent}pipes: [${eol}${inner}${pipe}${eol}${inner}`);
            if (!hasAsepritePipe(content, binding)) content = content.replace(/pipes:\s*\[/, `pipes: [${pipe} `);
        }
    }
    if (!hasValidAsepriteConfig(content)) return fail(ASEPRITE_CONFIG_ERROR);
    if (content !== original) fs.writeFileSync(configPath, content);

    // Build tool: goes next to @assetpack/core
    const target = pkg.devDependencies?.["@assetpack/core"] ? "devDependencies" : "dependencies";
    const legacy = !!(pkg.dependencies?.[LEGACY_ASEPRITE_DEPENDENCY] || pkg.devDependencies?.[LEGACY_ASEPRITE_DEPENDENCY]);
    if (legacy) {
        delete pkg.dependencies?.[LEGACY_ASEPRITE_DEPENDENCY];
        delete pkg.devDependencies?.[LEGACY_ASEPRITE_DEPENDENCY];
    }
    if (legacy || (!pkg.dependencies?.[ASEPRITE_DEPENDENCY] && !pkg.devDependencies?.[ASEPRITE_DEPENDENCY])) {
        pkg[target] = Object.fromEntries(
            Object.entries({ ...pkg[target], [ASEPRITE_DEPENDENCY]: "latest" }).sort(([a], [b]) =>
                a.localeCompare(b),
            ),
        );
        fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
    }
}

const SKELETON_DEPENDENCY = "skeleton-converter";
const SKELETON_IMPORT = `import { skeleton } from "${SKELETON_DEPENDENCY}/assetpack";`;
// Aseprite files are handled by `aseprite()` (spritesheets), not converted to skeletons.
const SKELETON_PIPE = `skeleton({ sources: ["dragonbones", "spriter"] })`;

/**
 * AssetPack plugin converting DragonBones and Spriter files into the Spine-style JSON + atlas
 * read by Spine/Rigby2D. Applied for the Spine2D/Rigby2D plugins when `@assetpack/core` is installed.
 * `.ase` and `.aseprite` are left to `aseprite()`.
 */
export function installSkeleton(rootFolder: string) {
    const pkgPath = path.join(rootFolder, "package.json");
    const configPath = path.join(rootFolder, ".assetpack.ts");
    if (!fs.existsSync(pkgPath) || !fs.existsSync(configPath)) return;
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
    if (!pkg.dependencies?.["@assetpack/core"] && !pkg.devDependencies?.["@assetpack/core"]) return;
    const original = fs.readFileSync(configPath, "utf-8");
    if (!/pipes:\s*\[/.test(original)) return;

    let content = original;
    if (!content.includes("skeleton(")) {
        content = content.replace(/^([ \t]*)pipes:\s*\[[ \t]*(\r?\n)([ \t]*)/m, (_, indent, eol, inner) => `${indent}pipes: [${eol}${inner}${SKELETON_PIPE},${eol}${inner}`);
        if (!content.includes("skeleton(")) content = content.replace(/pipes:\s*\[/, `pipes: [${SKELETON_PIPE}, `);
    }
    content = insertAfterImports(content, [SKELETON_IMPORT]);
    if (content !== original) fs.writeFileSync(configPath, content);

    const target = pkg.devDependencies?.["@assetpack/core"] ? "devDependencies" : "dependencies";
    if (!pkg.dependencies?.[SKELETON_DEPENDENCY] && !pkg.devDependencies?.[SKELETON_DEPENDENCY]) {
        pkg[target] = Object.fromEntries(
            Object.entries({ ...pkg[target], [SKELETON_DEPENDENCY]: "latest" }).sort(([a], [b]) => a.localeCompare(b)),
        );
        fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
    }
}

export function installPlugins({
    rootFolder,
    plugins,
    autoInstallAseprite = true,
}: {
    rootFolder: string;
    plugins: PluginEnum[];
    autoInstallAseprite?: boolean;
}) {
    const addAseprite = plugins.includes(PluginEnum.Aseprite);
    if (addAseprite || autoInstallAseprite) installAseprite(rootFolder, { required: addAseprite });
    if (plugins.length === 0) return;
    if (plugins.includes(PluginEnum.Spine2D) || plugins.includes(PluginEnum.Rigby2D)) installSkeleton(rootFolder);
    const addInk = plugins.includes(PluginEnum.Ink);
    if (addInk) installInk(rootFolder);
    let inkHandlerPlugins = plugins;

    // package.json: add dependencies (no install)
    const pkgPath = path.join(rootFolder, "package.json");
    if (fs.existsSync(pkgPath)) {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
        const deps: Record<string, string> = pkg.dependencies ?? {};
        const hasInk = addInk || deps[PLUGINS[PluginEnum.Ink].dependency] || pkg.devDependencies?.[PLUGINS[PluginEnum.Ink].dependency];
        const addDependency = (dependency: string) => {
            if (!pkg.devDependencies?.[dependency]) deps[dependency] ??= "latest";
        };
        for (const plugin of plugins) {
            if (plugin === PluginEnum.Aseprite) continue;
            const { dependency, extraDependencies = [], inkDependencies = [] } = PLUGINS[plugin];
            for (const dep of [dependency, ...extraDependencies, ...(hasInk ? inkDependencies : [])]) addDependency(dep);
        }
        if (addInk) {
            if (hasTimeSystem(rootFolder)) addDependency("zod");
            for (const plugin of INK_HANDLER_PLUGINS) {
                const { dependency, inkDependencies = [] } = PLUGINS[plugin];
                if (deps[dependency] || pkg.devDependencies?.[dependency]) inkDependencies.forEach(addDependency);
            }
            inkHandlerPlugins = INK_HANDLER_PLUGINS.filter((plugin) => {
                const { dependency } = PLUGINS[plugin];
                return deps[dependency] || pkg.devDependencies?.[dependency];
            });
        }
        pkg.dependencies = Object.fromEntries(
            Object.entries(deps).sort(([a], [b]) => a.localeCompare(b)),
        );
        fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
    }

    if (plugins.includes(PluginEnum.QuestSystem)) installQuestSystem(rootFolder);
    if (plugins.includes(PluginEnum.TimeSystem)) installTimeSystem(rootFolder);
    if (plugins.includes(PluginEnum.Inventory)) installInventory(rootFolder);
    if (addInk) installTimeInkCommands(rootFolder);

    // main file: imports (plus plugin setup statements) after the other imports
    const mainPath = ["src/main.tsx", "src/main.ts"]
        .map((f) => path.join(rootFolder, f))
        .find((f) => fs.existsSync(f));
    if (mainPath) {
        let content = fs.readFileSync(mainPath, "utf-8");
        for (const plugin of plugins) {
            const lines = PLUGINS[plugin].mainImports;
            if (lines.length === 0) continue;
            content = insertAfterImports(
                content,
                lines.filter((l) => l.startsWith("import")),
                lines.filter((l) => !l.startsWith("import")),
            );
        }
        fs.writeFileSync(mainPath, content);
    }

    // vite.config.ts: plugin chunks before the pixi.js chunk
    const vitePath = path.join(rootFolder, "vite.config.ts");
    if (fs.existsSync(vitePath)) {
        let content = fs.readFileSync(vitePath, "utf-8");
        const eol = content.includes("\r\n") ? "\r\n" : "\n";
        for (const plugin of plugins) {
            const { manualChunk } = PLUGINS[plugin];
            if (!manualChunk || content.includes(manualChunk)) continue;
            content = content.replace(
                /^([ \t]*)(if \(id\.includes\("pixi\.js"\)\))/m,
                (_, indent: string, rule: string) =>
                    `${indent}${manualChunk}${eol}${indent}${rule}`,
            );
        }
        fs.writeFileSync(vitePath, content);
    }

    // hashtag-commands.ts (ink templates only)
    const hashtagPath = path.join(rootFolder, INK_HASHTAGS);
    if (fs.existsSync(hashtagPath)) {
        let content = fs.readFileSync(hashtagPath, "utf-8");
        for (const plugin of inkHandlerPlugins) {
            const { hashtagImport, hashtagCall } = PLUGINS[plugin];
            if (!hashtagImport || !hashtagCall) continue;
            if (plugin === PluginEnum.Inventory && inventoryInkRegistration.test(content)) continue;
            content = insertAfterImports(content, [hashtagImport]);
            if (!content.includes(hashtagCall)) {
                content = `${content.replace(/\s*$/, "")}\n\n${hashtagCall}\n`;
            }
        }
        fs.writeFileSync(hashtagPath, content);
    }
}

export default installPlugins;
