import fs from "node:fs";
import path from "node:path";
import { type PackageManagerInfo, rewriteCommands, workflowSetupStep } from "../utils/package-manager";

/** Text files (relative to the project root) whose npm commands follow the package manager. */
const COMMAND_FILES = ["package.json", "README.md", "AGENTS.md", "vite.config.ts", "src-tauri/tauri.conf.json"];

function transform(file: string, fn: (text: string) => string) {
    if (!fs.existsSync(file)) return;
    const text = fs.readFileSync(file, "utf8");
    const next = fn(text);
    if (next !== text) fs.writeFileSync(file, next);
}

/** Sets `npm.packageManager` (the package manager VS Code uses for tasks and the scripts explorer). */
export function setVSCodePackageManager(text: string, pm: PackageManagerInfo): string {
    const key = /("npm\.packageManager"\s*:\s*)"[^"]*"/;
    if (key.test(text)) return text.replace(key, `$1"${pm.name}"`);
    const eol = text.includes("\r\n") ? "\r\n" : "\n";
    const entry = `  // package manager used by the npm scripts explorer${eol}  "npm.packageManager": "${pm.name}",`;
    const anchor = /^(\s*)"extensions\.ignoreRecommendations"\s*:\s*(?:true|false),?[^\S\r\n]*$/m;
    if (anchor.test(text)) return text.replace(anchor, (line) => `${line.replace(/,?$/, ",")}${eol}${entry}`);
    return text.replace(/^\{[^\S\r\n]*(\r?\n)/, (open) => `${open}${entry}${eol}`);
}

/** Adds, before every `actions/setup-node` step, the setup step the package manager needs (pnpm, bun). */
export function addWorkflowSetupSteps(text: string, pm: PackageManagerInfo): string {
    if (!workflowSetupStep(pm, "")) return text;
    const eol = text.includes("\r\n") ? "\r\n" : "\n";
    const out = text.split(/\r?\n/);
    // Walk backwards so insertions do not shift the indexes still to visit.
    for (let i = out.length - 1; i >= 0; i--) {
        if (!/uses:\s*actions\/setup-node@/.test(out[i])) continue;
        let start = i;
        while (start > 0 && !/^\s*- /.test(out[start])) start--;
        const indent = out[start].match(/^\s*/)?.[0] ?? "";
        const step = workflowSetupStep(pm, indent) as string;
        const alreadyThere = out.slice(Math.max(0, start - 6), start).some((l) => /pnpm\/action-setup|oven-sh\/setup-bun/.test(l));
        if (alreadyThere) continue;
        out.splice(start, 0, ...step.split("\n"), "");
    }
    return out.join(eol);
}

/** Mirrors `workspaces` of package.json in the `pnpm-workspace.yaml` that pnpm requires. */
function writePnpmWorkspace(rootFolder: string) {
    const target = path.join(rootFolder, "pnpm-workspace.yaml");
    const pkgFile = path.join(rootFolder, "package.json");
    if (fs.existsSync(target) || !fs.existsSync(pkgFile)) return;
    const workspaces = JSON.parse(fs.readFileSync(pkgFile, "utf8")).workspaces;
    const packages = Array.isArray(workspaces) ? workspaces : workspaces?.packages;
    if (!Array.isArray(packages) || packages.length === 0) return;
    fs.writeFileSync(target, `packages:\n${packages.map((p: string) => `  - ${JSON.stringify(p)}`).join("\n")}\n`);
}

/**
 * Adapts a freshly created project (templates are written for bun/npm) to the package manager of the user:
 * VS Code setting, CI workflows, package.json scripts, Tauri config and docs.
 */
export default function applyPackageManager(rootFolder: string, pm: PackageManagerInfo) {
    transform(path.join(rootFolder, ".vscode", "settings.json"), (t) => setVSCodePackageManager(t, pm));
    if (pm.name === "npm") return;

    const workflowsDir = path.join(rootFolder, ".github", "workflows");
    if (fs.existsSync(workflowsDir)) {
        for (const name of fs.readdirSync(workflowsDir).filter((n) => /\.ya?ml$/.test(n))) {
            transform(path.join(workflowsDir, name), (t) => addWorkflowSetupSteps(rewriteCommands(t, pm), pm));
        }
    }
    for (const rel of COMMAND_FILES) {
        const file = path.join(rootFolder, rel);
        transform(file, (t) => {
            const next = rewriteCommands(t, pm);
            if (rel.endsWith(".json")) JSON.parse(next); // never leave a broken JSON behind
            return next;
        });
    }
    if (pm.name === "pnpm") {
        writePnpmWorkspace(rootFolder);
        writeNpmrc(rootFolder);
    }
    if (pm.name === "yarn") {
        addYarnAnimejsDependency(rootFolder);
        if ((pm.yarnMajor ?? 0) >= 2) writeYarnrc(rootFolder);
    }
}

// Yarn requires the game to provide Pixi'VN's Anime.js peer explicitly.
function addYarnAnimejsDependency(rootFolder: string) {
    transform(path.join(rootFolder, "package.json"), (text) => {
        const pkg = JSON.parse(text);
        if (!pkg.dependencies?.react || !pkg.dependencies["@drincs/pixi-vn"]) return text;
        if (pkg.dependencies.animejs || pkg.devDependencies?.animejs) return text;
        pkg.dependencies.animejs = "^5.0.1";
        const eol = text.includes("\r\n") ? "\r\n" : "\n";
        return `${JSON.stringify(pkg, null, 2).replaceAll("\n", eol)}${eol}`;
    });
}

/**
 * Yarn 2+ settings the templates need:
 * - Plug'n'Play (the default) is not supported by Vite, AssetPack and native modules (sharp): use `node_modules`;
 * - Yarn 4.10+ quarantines versions published in the last day (`npmMinimalAgeGate`), and the templates require the
 *   latest Pixi'VN releases, often published hours before: the `@drincs` packages are exempted.
 */
export const YARNRC = 'nodeLinker: node-modules\nnpmPreapprovedPackages:\n  - "@drincs/*"\n';

/**
 * pnpm links every package through symlinks and only exposes direct dependencies. The templates are written for a
 * flat `node_modules`: Vite runs with `resolve.preserveSymlinks` (so dependencies of linked packages, such as
 * `framer-motion` for `motion`, are not found) and some imports come from transitive dependencies (`zod`).
 */
export const PNPM_NODE_LINKER = "node-linker=hoisted";

function writeNpmrc(rootFolder: string) {
    const target = path.join(rootFolder, ".npmrc");
    const text = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : "";
    if (/^\s*node-linker\s*=/m.test(text)) return;
    fs.writeFileSync(target, `${text}${text && !text.endsWith("\n") ? "\n" : ""}${PNPM_NODE_LINKER}\n`);
}

function writeYarnrc(rootFolder: string) {
    const target = path.join(rootFolder, ".yarnrc.yml");
    if (fs.existsSync(target)) return;
    fs.writeFileSync(target, YARNRC);
}
