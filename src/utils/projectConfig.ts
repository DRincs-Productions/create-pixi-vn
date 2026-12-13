import fs from "node:fs";
import path from "node:path";
import { version } from "../../package.json";
import EngineEnum from "../enum/EngineEnum";
import GameTypesEnum from "../enum/GameTypesEnum";
import NarrativeLanguagesEnum from "../enum/NarrativeLanguagesEnum";
import UIFrameworkEnum from "../enum/UIFrameworkEnum";

/**
 * What was chosen when the project was created, like `components.json` for shadcn/ui
 * (whose settings are not repeated here). `create-pixi-vn add` keeps it up to date.
 */
export const PROJECT_CONFIG_FILE = "game-project.json";

export type ProjectConfig = {
    /** The create-pixi-vn version that created the project. */
    version: string;
    /** The template the project was created from, e.g. `react/visual-novel-ink`. */
    template: string;
    gameType: string;
    ui: string;
    narrativeLanguage: string;
    engine: string;
    /** Ids of the installed plugins, as accepted by `create-pixi-vn add`. */
    plugins: string[];
};

const GAME_TYPES: Partial<Record<GameTypesEnum, string>> = {
    [GameTypesEnum.VisualNovel]: "visual-novel",
    [GameTypesEnum.PointAndClick]: "point-and-click",
    [GameTypesEnum.InteractiveFiction]: "interactive-fiction",
};
const UI_FRAMEWORKS: Record<UIFrameworkEnum, string> = {
    [UIFrameworkEnum.React]: "react",
    [UIFrameworkEnum.Vue]: "vue",
    [UIFrameworkEnum.Angular]: "angular",
};
const NARRATIVE_LANGUAGES: Record<NarrativeLanguagesEnum, string> = {
    [NarrativeLanguagesEnum.Ink]: "ink",
    [NarrativeLanguagesEnum.Renpy]: "renpy",
    [NarrativeLanguagesEnum.Typescript]: "typescript",
};
const ENGINES: Record<EngineEnum, string> = {
    [EngineEnum.Roves]: "roves",
    [EngineEnum.Tauri]: "tauri",
};

/** Builds the config of a React template; `undefined` for the other templates. */
export function createProjectConfig({
    template,
    gameType,
    UIFramework,
    narrativeLanguage,
    engine,
    plugins,
}: {
    template: string;
    gameType: GameTypesEnum;
    UIFramework?: UIFrameworkEnum;
    narrativeLanguage?: NarrativeLanguagesEnum;
    engine?: EngineEnum;
    plugins: string[];
}): ProjectConfig | undefined {
    if (UIFramework !== UIFrameworkEnum.React || narrativeLanguage === undefined || engine === undefined) return;
    const type = GAME_TYPES[gameType];
    if (!type) return;
    return {
        version,
        template: template.replace(/^templates\//, ""),
        gameType: type,
        ui: UI_FRAMEWORKS[UIFramework],
        narrativeLanguage: NARRATIVE_LANGUAGES[narrativeLanguage],
        engine: ENGINES[engine],
        plugins,
    };
}

function configPath(rootFolder: string) {
    return path.join(rootFolder, PROJECT_CONFIG_FILE);
}

export function readProjectConfig(rootFolder: string): ProjectConfig | undefined {
    const file = configPath(rootFolder);
    if (!fs.existsSync(file)) return;
    return JSON.parse(fs.readFileSync(file, "utf-8"));
}

export function writeProjectConfig(rootFolder: string, config: ProjectConfig) {
    fs.writeFileSync(configPath(rootFolder), `${JSON.stringify(config, null, 2)}\n`);
}

const union = (a: string[] = [], b: string[]) => [...new Set([...a, ...b])];

/**
 * Adds plugins to an existing `game-project.json`. Does nothing when the project has none.
 * `order` sorts the plugin ids (the order of `create-pixi-vn add`).
 */
export function updateProjectConfig(
    rootFolder: string,
    { plugins = [], order = [] }: { plugins?: string[]; order?: string[] },
) {
    const config = readProjectConfig(rootFolder);
    if (!config) return;
    const rank = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
    config.plugins = union(config.plugins, plugins).sort((a, b) => rank(a) - rank(b));
    writeProjectConfig(rootFolder, config);
}
