import { cancel } from "@clack/prompts";
import path from "node:path";
import { GAME_TYPES } from "../constats";
import GameTypesEnum from "../enum/GameTypesEnum";
import NarrativeLanguagesEnum from "../enum/NarrativeLanguagesEnum";
import UIFrameworkEnum from "../enum/UIFrameworkEnum";
import EngineEnum from "../enum/EngineEnum";
import gameTypeQuestions from "../questions/gameTypeQuestions";
import projectInfoQuestions from "../questions/projectInfoQuestions";
import { createProjectConfig, type ProjectConfig } from "../utils/projectConfig";
import { readProjectDependencies } from "../utils/roves";
import { pluginIdsOf } from "./addPlugins";
import installPlugins, { PLUGINS } from "./installPlugins";
import PluginEnum from "../enum/PluginEnum";
import creatingProject from "./creatingProject";
import t from "../i18n";

const cwd = process.cwd();

export default async function selectTemplate(): Promise<{
    rootFolder: string;
    fileToOpen?: string;
    canReplaceUI: boolean;
    /** The content of `game-project.json` (React templates only). */
    projectConfig?: ProjectConfig;
}> {
    let fileToOpen: string | undefined = undefined;

    let { description, overwrite, packageName, projectName, foltderName } =
        await projectInfoQuestions();
    let { UIFramework, gameType, narrativeLanguage, engine, identifier, plugins } =
        await gameTypeQuestions({
            packageName,
        });

    const rootFolder = path.join(cwd, foltderName);

    let template: string;
    switch (gameType) {
        case GameTypesEnum.VisualNovel:
            switch (UIFramework) {
                case UIFrameworkEnum.React:
                    switch (narrativeLanguage) {
                        case NarrativeLanguagesEnum.Typescript:
                            if (engine === EngineEnum.Tauri) {
                                template = "templates/react/visual-novel-tauri";
                            } else {
                                template = "templates/react/visual-novel";
                            }
                            fileToOpen = "src/content/labels/start.label.ts";
                            break;
                        case NarrativeLanguagesEnum.Ink:
                            if (engine === EngineEnum.Tauri) {
                                template = "templates/react/visual-novel-ink-tauri";
                            } else {
                                template = "templates/react/visual-novel-ink";
                            }
                            fileToOpen = "ink/start.ink";
                            break;
                        case NarrativeLanguagesEnum.Renpy:
                            cancel(t("noTemplate"));
                            process.exit(0);
                        default:
                            cancel(t("unknownNarrative"));
                            process.exit(0);
                    }
                    break;
                case UIFrameworkEnum.Vue:
                case UIFrameworkEnum.Angular:
                    cancel(t("noGameUI"));
                    process.exit(0);
                default:
                    cancel(t("unknownUI"));
                    process.exit(0);
            }
            break;
        case GameTypesEnum.PointAndClick:
            switch (UIFramework) {
                case UIFrameworkEnum.React:
                    switch (narrativeLanguage) {
                        case NarrativeLanguagesEnum.Typescript:
                            if (engine === EngineEnum.Tauri) {
                                template = "templates/react/point-and-click-tauri";
                            } else {
                                template = "templates/react/point-and-click";
                            }
                            fileToOpen = "src/content/labels/start.label.ts";
                            break;
                        case NarrativeLanguagesEnum.Ink:
                            if (engine === EngineEnum.Tauri) {
                                template = "templates/react/point-and-click-ink-tauri";
                            } else {
                                template = "templates/react/point-and-click-ink";
                            }
                            fileToOpen = "ink/start.ink";
                            break;
                        case NarrativeLanguagesEnum.Renpy:
                            cancel(t("noTemplate"));
                            process.exit(0);
                        default:
                            cancel(t("unknownNarrative"));
                            process.exit(0);
                    }
                    break;
                case UIFrameworkEnum.Vue:
                case UIFrameworkEnum.Angular:
                    cancel(t("noGameUI"));
                    process.exit(0);
                default:
                    cancel(t("unknownUI"));
                    process.exit(0);
            }
            break;
        case GameTypesEnum.InteractiveFiction:
            switch (UIFramework) {
                case UIFrameworkEnum.React:
                    switch (narrativeLanguage) {
                        case NarrativeLanguagesEnum.Typescript:
                            if (engine === EngineEnum.Tauri) {
                                template = "templates/react/interactive-fiction-tauri";
                            } else {
                                template = "templates/react/interactive-fiction";
                            }
                            fileToOpen = "src/content/labels/start.label.ts";
                            break;
                        case NarrativeLanguagesEnum.Ink:
                            if (engine === EngineEnum.Tauri) {
                                template = "templates/react/interactive-fiction-ink-tauri";
                            } else {
                                template = "templates/react/interactive-fiction-ink";
                            }
                            fileToOpen = "ink/start.ink";
                            break;
                        case NarrativeLanguagesEnum.Renpy:
                            cancel(t("noTemplate"));
                            process.exit(0);
                        default:
                            cancel(t("unknownNarrative"));
                            process.exit(0);
                    }
                    break;
                case UIFrameworkEnum.Vue:
                case UIFrameworkEnum.Angular:
                    cancel(t("noGameUI"));
                    process.exit(0);
                default:
                    cancel(t("unknownUI"));
                    process.exit(0);
            }
            break;
        case GameTypesEnum.GameEngine:
            template = "templates/game-engine";
            fileToOpen = "src/index.ts";
            break;
        case GameTypesEnum.Library:
            template = "templates/lib";
            fileToOpen = "src/index.ts";
            break;
        default:
            cancel(t("unknownGame"));
            process.exit(0);
    }

    await creatingProject({
        rootFolder,
        template,
        packageName,
        description,
        projectName,
        overwrite,
        identifier,
    });

    installPlugins({ rootFolder, plugins });
    // Aseprite is added automatically when the template uses AssetPack.
    const installed = [...plugins];
    if (readProjectDependencies(rootFolder)?.[PLUGINS[PluginEnum.Aseprite].dependency]) installed.push(PluginEnum.Aseprite);
    const projectConfig = createProjectConfig({
        template,
        gameType,
        UIFramework,
        narrativeLanguage,
        engine,
        plugins: pluginIdsOf(installed),
    });

    const canReplaceUI = GAME_TYPES.find((f) => f.type === gameType)?.canReplaceUI ?? false;

    return {
        rootFolder,
        fileToOpen,
        canReplaceUI,
        projectConfig,
    };
}
