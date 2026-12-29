import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("../../templates/plugins/time-system/", import.meta.url));
const timeData = "src/content/time-data.ts";
const clock = "src/components/game-clock.tsx";
const inkCommands = "src/content/ink/time-commands.ts";
const builtInClock = "src/components/screens/navigation/time.tsx";
const clockImport = 'import { GameClock } from "@/components/game-clock";';

export function hasTimeSystem(rootFolder: string) {
    return fs.existsSync(path.join(rootFolder, clock));
}

function clockPlacement(rootFolder: string) {
    const menubar = "src/components/screens/narration/narration-menubar.tsx";
    return fs.existsSync(path.join(rootFolder, menubar))
        ? {
              file: menubar,
              anchor: '<ThemeModeToggle className="ml-auto" />',
              replacement: '<GameClock expandable />\n                <ThemeModeToggle />',
              mount: "<GameClock expandable />",
          }
        : {
              file: "src/routes/game/narration.tsx",
              anchor: "<NarrationScreen />",
              replacement: "<NarrationScreen />\n            <GameClock />",
              mount: "<GameClock />",
          };
}

function copyMissing(rootFolder: string, file: string) {
    const target = path.join(rootFolder, file);
    if (fs.existsSync(target)) return;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(source, file), target);
}

export function installTimeInkCommands(rootFolder: string) {
    const exists = (file: string) => fs.existsSync(path.join(rootFolder, file));
    if (hasTimeSystem(rootFolder) && exists(timeData) && exists("src/content/ink/hashtag-commands.ts")) {
        copyMissing(rootFolder, inkCommands);
    }
}

export function installTimeSystem(rootFolder: string) {
    const exists = (file: string) => fs.existsSync(path.join(rootFolder, file));
    if (exists(builtInClock) && exists(timeData)) return;

    const { file, anchor, replacement, mount } = clockPlacement(rootFolder);
    const target = path.join(rootFolder, file);
    if (!exists("src/content/index.ts") || !exists(file)) {
        throw new Error("Time System requires a Pixi’VN React narration template");
    }
    const original = fs.readFileSync(target, "utf8");
    if (!original.includes(mount) && !original.includes(anchor)) {
        throw new Error(`could not locate the clock placement in ${file}`);
    }

    copyMissing(rootFolder, timeData);
    copyMissing(rootFolder, clock);
    const eol = original.includes("\r\n") ? "\r\n" : "\n";
    let updated = original.includes(mount) ? original : original.replace(anchor, replacement.replace("\n", eol));
    if (!updated.includes(clockImport)) updated = `${clockImport}${eol}${updated}`;
    if (updated !== original) fs.writeFileSync(target, updated);
    installTimeInkCommands(rootFolder);
}

export function verifyTimeSystem(rootFolder: string) {
    const exists = (file: string) => fs.existsSync(path.join(rootFolder, file));
    if (!exists(timeData)) throw new Error(`could not set up ${timeData}`);
    if (exists(builtInClock)) return;

    const { file, mount } = clockPlacement(rootFolder);
    const content = fs.readFileSync(path.join(rootFolder, file), "utf8");
    if (!exists(clock) || !content.includes(clockImport) || !content.includes(mount)) {
        throw new Error(`could not mount the game clock in ${file}`);
    }
    if (exists("src/content/ink/hashtag-commands.ts") && !exists(inkCommands)) {
        throw new Error("could not register the Ink time commands");
    }
}
