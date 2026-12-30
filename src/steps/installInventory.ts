import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const view = "src/components/menus/inventory-menu.tsx";
const contentExamples = ["src/content/items.ts", "src/content/inventories.ts", "src/content/shops.ts"];
const tools = "src/components/screens/navigation/tools.tsx";
const rootRoute = "src/routes/__root.tsx";
const viteConfig = "vite.config.ts";
const hashtags = "src/content/ink/hashtag-commands.ts";
export const inventoryInkRegistration = /\bcreateInventoryHandler\s*\(/;

const edits = [
    {
        file: tools,
        importLine: 'import { InventoryBalance, InventoryTrigger } from "@/components/menus/inventory-menu";',
        anchor: '                <ToolButton\n                    ariaLabel={t("map")}',
        insertion: "                <InventoryBalance />\n                <InventoryTrigger button={ToolButton} />\n",
    },
    {
        file: rootRoute,
        importLine: 'import { InventoryMenu } from "@/components/menus/inventory-menu";',
        anchor: "                <MemoMenu />",
        insertion: "                <InventoryMenu />\n",
    },
    {
        file: viteConfig,
        importLine: 'import { vitePluginInventory } from "@drincs/pixi-vn-inventory/vite";',
        anchor: "            VitePWA(",
        insertion: "            vitePluginInventory({ typeFilePath: \"./src/inventory.keys.gen.ts\" }),\n",
        existing: /\bvitePluginInventory\s*\(/,
    },
];

export function installInventory(rootFolder: string) {
    const changes = edits.map(({ file, anchor, importLine, insertion, existing }) => {
        const target = path.join(rootFolder, file);
        if (!fs.existsSync(target)) throw new Error("Inventory requires a Point & Click React template");
        const source = fs.readFileSync(target, "utf8");
        if (existing?.test(source)) return { target, source, updated: source };
        const eol = source.includes("\r\n") ? "\r\n" : "\n";
        const withEol = (text: string) => text.replace(/\n/g, eol);
        const marker = withEol(insertion);
        let updated = source;
        if (!updated.includes(marker)) {
            if (!updated.includes(withEol(anchor))) throw new Error(`could not locate the inventory integration in ${file}`);
            updated = updated.replace(withEol(anchor), marker + withEol(anchor));
        }
        if (!updated.includes(importLine)) updated = `${importLine}${eol}${updated}`;
        return { target, source, updated };
    });

    // The examples depend on each other: next to existing content they could refer to missing items.
    const hasContent = contentExamples.some((file) => fs.existsSync(path.join(rootFolder, file)));
    for (const file of [view, ...(hasContent ? [] : contentExamples)]) {
        const target = path.join(rootFolder, file);
        if (fs.existsSync(target)) continue;
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.copyFileSync(fileURLToPath(new URL(`../../templates/plugins/inventory/${file}`, import.meta.url)), target);
    }
    for (const { target, source, updated } of changes) {
        if (source !== updated) fs.writeFileSync(target, updated);
    }
}

export function verifyInventory(rootFolder: string) {
    if (!fs.existsSync(path.join(rootFolder, view))) throw new Error("could not create the inventory view");
    if (!contentExamples.some((file) => fs.existsSync(path.join(rootFolder, file)))) {
        throw new Error("could not create the inventory content examples");
    }
    for (const { file, importLine, insertion, existing } of edits) {
        const source = fs.readFileSync(path.join(rootFolder, file), "utf8").replace(/\r\n/g, "\n");
        if (existing?.test(source)) continue;
        if (!source.includes(importLine) || !source.includes(insertion)) {
            throw new Error(`could not set up inventory in ${file}`);
        }
    }
    const ink = path.join(rootFolder, hashtags);
    if (fs.existsSync(ink) && !inventoryInkRegistration.test(fs.readFileSync(ink, "utf8"))) {
        throw new Error("could not register the Ink inventory commands");
    }
}
