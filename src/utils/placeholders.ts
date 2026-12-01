import fs from "node:fs";
import path from "node:path";

/** Placeholders that templates use and that are replaced when a project is created. */
export const PLACEHOLDERS = ["my-app-package-name", "my-app-description", "my-app-project-name"];

/**
 * Template files (POSIX paths relative to the template root) in which the placeholders are replaced.
 * Every template file that contains a placeholder must be listed here.
 */
export const PLACEHOLDER_FILES = [
    "package.json",
    "vite.config.ts",
    "index.html",
    "README.md",
    ".vscode/launch.json",
    "src-tauri/Cargo.toml",
    "src-tauri/tauri.conf.json",
    "playground/vite.config.ts",
    "playground/tsconfig.json",
];

export function applyReplacements(
    content: string,
    packageName: string,
    description: string,
    projectName: string,
    identifier?: string,
): string {
    if (identifier) {
        content = content.replace(/com\.my-app-project-name\.app/g, identifier);
    }
    content = content.replace(/my-app-package-name/g, packageName);
    content = content.replace(/my-app-description/g, description);
    content = content.replace(/my-app-project-name/g, projectName);
    return content;
}

/** Replaces the placeholders in every {@link PLACEHOLDER_FILES} entry that exists in `rootFolder`. */
export function replacePlaceholders(
    rootFolder: string,
    packageName: string,
    description: string,
    projectName: string,
    identifier?: string,
) {
    for (const file of PLACEHOLDER_FILES) {
        const filePath = path.join(rootFolder, ...file.split("/"));
        if (!fs.existsSync(filePath)) continue;
        fs.writeFileSync(
            filePath,
            applyReplacements(fs.readFileSync(filePath, "utf-8"), packageName, description, projectName, identifier),
        );
    }
}
