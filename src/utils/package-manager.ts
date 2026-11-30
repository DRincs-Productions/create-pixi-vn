import { pkgFromUserAgent } from "./pkg-utility";

export const PACKAGE_MANAGERS = ["npm", "pnpm", "yarn", "bun"] as const;
export type PackageManager = (typeof PACKAGE_MANAGERS)[number];

export interface PackageManagerInfo {
    name: PackageManager;
    /** Yarn only: major version (classic is 1, Berry is 2+). */
    yarnMajor?: number;
}

/** The package manager that launched the CLI (`npm create`, `pnpm create`, ...); npm when unknown or unsupported. */
export function detectPackageManager(userAgent: string | undefined): PackageManagerInfo {
    const info = pkgFromUserAgent(userAgent);
    const name = PACKAGE_MANAGERS.find((pm) => pm === info?.name);
    if (!name) return { name: "npm" };
    if (name === "yarn") {
        const major = Number.parseInt(info?.version?.split(".")[0] ?? "", 10);
        return { name, yarnMajor: Number.isNaN(major) ? undefined : major };
    }
    return { name };
}

/** Commands of one package manager, in the form they take inside files (scripts, workflows, docs). */
export interface PackageManagerCommands {
    /** Plain install, e.g. `npm install`. */
    install: string;
    /** Reproducible install from the lockfile, e.g. `npm ci`. */
    frozen: string;
    /** Same as {@link frozen} but without installing the workspaces (npm: `--workspaces=false`). */
    frozenRoot: string;
    frozenWorkspace(workspace: string): string;
    run(script: string): string;
    runWorkspace(script: string, workspace: string): string;
    test: string;
    /** Runs a binary installed in the project, e.g. `npx tauri`. */
    execLocal(bin: string): string;
}

export function getCommands({ name, yarnMajor }: PackageManagerInfo): PackageManagerCommands {
    switch (name) {
        case "pnpm":
            return {
                install: "pnpm install",
                frozen: "pnpm install --frozen-lockfile",
                frozenRoot: "pnpm install --frozen-lockfile --ignore-workspace",
                frozenWorkspace: (ws) => `pnpm install --frozen-lockfile --filter ${ws}`,
                run: (s) => `pnpm run ${s}`,
                runWorkspace: (s, ws) => `pnpm --filter ${ws} run ${s}`,
                test: "pnpm test",
                execLocal: (bin) => `pnpm exec ${bin}`,
            };
        case "yarn": {
            const frozen = yarnMajor !== undefined && yarnMajor < 2 ? "yarn install --frozen-lockfile" : "yarn install --immutable";
            return {
                install: "yarn install",
                frozen,
                frozenRoot: frozen,
                frozenWorkspace: () => frozen,
                run: (s) => `yarn run ${s}`,
                runWorkspace: (s, ws) => `yarn workspace ${ws} run ${s}`,
                test: "yarn test",
                execLocal: (bin) => `yarn run ${bin}`,
            };
        }
        case "bun":
            return {
                install: "bun install",
                frozen: "bun install --frozen-lockfile",
                frozenRoot: "bun install --frozen-lockfile",
                frozenWorkspace: (ws) => `bun install --frozen-lockfile --filter ${ws}`,
                run: (s) => `bun run ${s}`,
                runWorkspace: (s, ws) => `bun run --filter ${ws} ${s}`,
                test: "bun run test",
                execLocal: (bin) => `bunx ${bin}`,
            };
        default:
            return {
                install: "npm install",
                frozen: "npm ci",
                frozenRoot: "npm ci --workspaces=false",
                frozenWorkspace: (ws) => `npm ci -w ${ws}`,
                run: (s) => `npm run ${s}`,
                runWorkspace: (s, ws) => `npm run ${s} -w ${ws}`,
                test: "npm test",
                execLocal: (bin) => `npx ${bin}`,
            };
    }
}

/**
 * Rewrites the npm commands found in a text (workflow, script, README, ...) for another package manager.
 *
 * Deliberately left untouched: `npm publish`/`npm login` (publishing goes through npm whatever the project uses),
 * global installs (`npm install -g npm@11`), and `npx` invocations of remote packages (`npx --yes skills@latest`).
 * `npx tauri` is the only `npx` rewritten, because it runs a binary installed in the project.
 */
export function rewriteCommands(text: string, pm: PackageManagerInfo): string {
    const c = getCommands(pm);
    const ws = "([\\w./@-]+)";
    const script = "([\\w:.-]+)";
    return (
        text
            // package.json / workflow commands, most specific first
            .replace(new RegExp(`\\bnpm ci -w ${ws}`, "g"), (_, w) => c.frozenWorkspace(w))
            .replace(new RegExp(`\\bnpm run ${script} -w ${ws}`, "g"), (_, s, w) => c.runWorkspace(s, w))
            .replace(/\bnpm ci --workspaces=false\b/g, c.frozenRoot)
            .replace(/\bnpm ci(?: --include=optional)?(?![\w-])/g, (m) => (pm.name === "npm" ? m : c.frozen))
            .replace(/\bnpm (?:i|install)\b(?=\s*$|\s*[`'"&|;)\].,]|\s+(?:or|and)\b)/gm, c.install)
            .replace(/\bnpm run(?=[^\S\r\n]*$)/gm, c.run("").trimEnd()) // script name on the next line (comments)
            .replace(new RegExp(`\\bnpm run ${script}`, "g"), (_, s) => c.run(s))
            .replace(/\bnpm test\b/g, c.test)
            .replace(/\bnpx tauri\b/g, c.execLocal("tauri"))
    );
}

/** Workflow steps that must run before `actions/setup-node`, for the managers the runners do not ship. */
export function workflowSetupStep(pm: PackageManagerInfo, indent: string): string | undefined {
    switch (pm.name) {
        case "pnpm":
            return [`- name: setup pnpm`, `  uses: pnpm/action-setup@v4`, `  with:`, `    version: 10`]
                .map((l) => indent + l)
                .join("\n");
        case "bun":
            return [`- name: setup bun`, `  uses: oven-sh/setup-bun@v2`].map((l) => indent + l).join("\n");
        default:
            return undefined;
    }
}
