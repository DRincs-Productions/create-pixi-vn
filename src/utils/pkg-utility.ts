export function pkgFromUserAgent(userAgent: string | undefined) {
    if (!userAgent) return undefined;
    const pkgSpec = userAgent.split(" ")[0];
    const pkgSpecArr = pkgSpec.split("/");
    return {
        name: pkgSpecArr[0],
        version: pkgSpecArr[1],
    };
}

/** Lockfiles shipped by the templates that must never end up in a created project. */
export const LOCK_FILES = ["package-lock.json", "bun.lock", "bun.lockb"];
