import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const view = "src/components/menus/inventory-menu.tsx";
const contentExamples = ["src/content/items.ts", "src/content/inventories.ts", "src/content/shops.ts"];
const hashtags = "src/content/ink/hashtag-commands.ts";
export const inventoryInkRegistration = /\bcreateInventoryHandler\s*\(/;

type Edit = {
    file: string;
    /** Found in files that already have this edit. */
    installed: RegExp;
    /** Start of the line that the insertion goes before. The first group is its indentation. */
    anchor: RegExp;
    insertion: string[];
    importLine?: string;
};

const openInventory: Omit<Edit, "file"> = {
    installed: /\bconst setInventory =/,
    anchor: /^([ \t]*)const setSettings =/m,
    insertion: ['const setInventory = useSetSearchParamState<boolean>("inventory");'],
};

/** Where the inventory is opened from: the first file that exists tells the kind of game. */
const placements: Edit[][] = [
    // Point & Click: navigation tools
    [
        {
            file: "src/components/screens/navigation/tools.tsx",
            installed: /<InventoryTrigger\b/,
            anchor: /^([ \t]*)<ToolButton\s+ariaLabel=\{t\("map"\)\}/m,
            insertion: ["<InventoryBalance />", "<InventoryTrigger button={ToolButton} />"],
            importLine: 'import { InventoryBalance, InventoryTrigger } from "@/components/menus/inventory-menu";',
        },
    ],
    // Visual Novel: quick tools under the dialogue
    [
        { file: "src/components/quick-tools.tsx", ...openInventory },
        {
            file: "src/components/quick-tools.tsx",
            installed: /\bsetInventory\(true\)/,
            anchor: /^([ \t]*)<Toggle\s/m,
            insertion: [
                "<Button",
                '    variant="ghost"',
                '    size="xs"',
                '    className="h-5 px-1 text-[10px] sm:h-6 sm:px-2 sm:text-xs"',
                "    onClick={() => setInventory(true)}",
                ">",
                '    {t("inventoryTitle", { defaultValue: "Inventory" })}',
                "</Button>",
            ],
        },
    ],
    // Interactive Fiction: top bar, before the clock and the theme buttons
    [
        { file: "src/components/screens/narration/narration-menubar.tsx", ...openInventory },
        {
            file: "src/components/screens/narration/narration-menubar.tsx",
            installed: /\bsetInventory\(true\)/,
            anchor: /^([ \t]*)<(?:GameClock|ThemeModeToggle)\b/m,
            insertion: [
                '<Button variant="ghost" size="sm" onClick={() => setInventory(true)}>',
                '    {t("inventoryTitle", { defaultValue: "Inventory" })}',
                "</Button>",
            ],
            importLine: 'import { Button } from "@/components/ui/button";',
        },
    ],
];

const commonEdits: Edit[] = [
    {
        file: "src/routes/__root.tsx",
        installed: /<InventoryMenu\b/,
        anchor: /^([ \t]*)<(?:MemoMenu|OfflineAllert) \/>/m,
        insertion: ["<InventoryMenu />"],
        importLine: 'import { InventoryMenu } from "@/components/menus/inventory-menu";',
    },
    {
        file: "vite.config.ts",
        installed: /\bvitePluginInventory\s*\(/,
        anchor: /^([ \t]*)VitePWA\(/m,
        insertion: ['vitePluginInventory({ typeFilePath: "./src/inventory.keys.gen.ts" }),'],
        importLine: 'import { vitePluginInventory } from "@drincs/pixi-vn-inventory/vite";',
    },
];

function getEdits(rootFolder: string) {
    const exists = ({ file }: Edit) => fs.existsSync(path.join(rootFolder, file));
    const placement = placements.find(([edit]) => exists(edit));
    if (!placement || !commonEdits.every(exists)) {
        throw new Error("Inventory requires a Pixi’VN React game template");
    }
    return [...placement, ...commonEdits];
}

export function installInventory(rootFolder: string) {
    const updates = new Map<string, string>();
    for (const { file, installed, anchor, insertion, importLine } of getEdits(rootFolder)) {
        const source = updates.get(file) ?? fs.readFileSync(path.join(rootFolder, file), "utf8");
        if (installed.test(source)) continue;
        if (!anchor.test(source)) throw new Error(`could not locate the inventory integration in ${file}`);
        const eol = source.includes("\r\n") ? "\r\n" : "\n";
        const updated = source.replace(
            anchor,
            (match, indent: string) => insertion.map((line) => `${indent}${line}${eol}`).join("") + match,
        );
        updates.set(file, importLine && !source.includes(importLine) ? `${importLine}${eol}${updated}` : updated);
    }

    // The examples depend on each other: next to existing content they could refer to missing items.
    const hasContent = contentExamples.some((file) => fs.existsSync(path.join(rootFolder, file)));
    for (const file of [view, ...(hasContent ? [] : contentExamples)]) {
        const target = path.join(rootFolder, file);
        if (fs.existsSync(target)) continue;
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.copyFileSync(fileURLToPath(new URL(`../../templates/plugins/inventory/${file}`, import.meta.url)), target);
    }
    for (const [file, updated] of updates) fs.writeFileSync(path.join(rootFolder, file), updated);
}

export function verifyInventory(rootFolder: string) {
    if (!fs.existsSync(path.join(rootFolder, view))) throw new Error("could not create the inventory view");
    if (!contentExamples.some((file) => fs.existsSync(path.join(rootFolder, file)))) {
        throw new Error("could not create the inventory content examples");
    }
    for (const { file, installed } of getEdits(rootFolder)) {
        if (!installed.test(fs.readFileSync(path.join(rootFolder, file), "utf8"))) {
            throw new Error(`could not set up inventory in ${file}`);
        }
    }
    const ink = path.join(rootFolder, hashtags);
    if (fs.existsSync(ink) && !inventoryInkRegistration.test(fs.readFileSync(ink, "utf8"))) {
        throw new Error("could not register the Ink inventory commands");
    }
}
