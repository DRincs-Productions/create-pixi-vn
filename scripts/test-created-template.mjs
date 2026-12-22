// Creates a project from a template the way `create-pixi-vn` does (template files without lockfiles, adapted to the
// package manager), then installs its dependencies and builds it with that package manager.
//
// Usage: node scripts/test-created-template.mjs <template> [npm|pnpm|yarn|bun]
//   <template>: a folder of templates/react (e.g. visual-novel-ink-tauri) or `lib`.
//   The package manager is chosen at random when omitted (or from the PM environment variable).
import { cpSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execa } from "execa";
import applyPackageManager from "../dist/steps/applyPackageManager.mjs";
import { detectPackageManager } from "../dist/utils/package-manager.mjs";
import { LOCK_FILES } from "../dist/utils/pkg-utility.mjs";

const MANAGERS = ["npm", "pnpm", "yarn", "bun"];
const template = process.argv[2];
// Yarn does not install peer dependencies: libraries are not supported with it (the CLI warns the user).
const allowed = template === "lib" ? MANAGERS.filter((m) => m !== "yarn") : MANAGERS;
const pm = process.argv[3] ?? process.env.PM ?? allowed[Math.floor(Math.random() * allowed.length)];
if (!template || !allowed.includes(pm)) {
    throw new Error(`Usage: test-created-template.mjs <template> [${allowed.join("|")}]`);
}

const templateDir = fileURLToPath(
    new URL(template === "lib" ? "../templates/lib/" : `../templates/react/${template}/`, import.meta.url),
);
const rootFolder = mkdtempSync(path.join(os.tmpdir(), `created-${template}-`));
const run = (command, args) => execa(command, args, { cwd: rootFolder, stdio: "inherit" });

console.log(`::group::${template} with ${pm}`);
try {
    const { stdout: version } = await execa(pm, ["--version"]);
    console.log(`Package manager: ${pm} ${version.trim()}`);
    cpSync(templateDir, rootFolder, {
        recursive: true,
        filter: (source) => ![".git", "node_modules", "dist", ...LOCK_FILES].includes(path.basename(source)),
    });
    applyPackageManager(rootFolder, detectPackageManager(`${pm}/${version.trim()} node/${process.version}`));
    console.log("::endgroup::");

    console.log(`::group::${pm} install`);
    await run(pm, ["install"]);
    if (template === "interactive-fiction" || template === "interactive-fiction-tauri") {
        const installed = readdirSync(path.join(rootFolder, "node_modules"), { recursive: true, withFileTypes: true })
            .find((entry) => entry.name === "animejs" && path.basename(entry.parentPath) === "node_modules");
        if (installed) {
            throw new Error(`${template} installed Anime.js at ${path.join(installed.parentPath, installed.name)}`);
        }
    }
    console.log("::endgroup::");

    console.log(`::group::${pm} run build`);
    await run(pm, ["run", "build"]);
    console.log("::endgroup::");
    console.log(`✔ ${template} created and built with ${pm}`);
} catch (error) {
    console.log("::endgroup::");
    console.error(`✖ ${template} failed with ${pm}`);
    throw error;
} finally {
    rmSync(rootFolder, { recursive: true, force: true });
}
