export function isValidPackageName(projectName: string) {
    return /^(?:@[a-z\d\-*~][a-z\d\-*._~]*\/)?[a-z\d\-~][a-z\d\-._~]*$/.test(projectName);
}

export function toValidPackageName(projectName: string) {
    const trimmed = projectName.trim();
    if (isValidPackageName(trimmed)) {
        return trimmed;
    }
    return trimmed
        .toLowerCase()
        .replace(/\s+/g, "-")
        .replace(/^[._]/, "")
        .replace(/[^a-z\d\-~]+/g, "-");
}

/** Directory name suggested for a package name: drops the npm scope (`@scope/name` -> `name`). */
export function toDirectoryName(packageName: string) {
    return packageName.replace(/^@[^/]+\//, "");
}
