import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LOCK_FILES } from "../dist/utils/pkg-utility.mjs";

describe("template lockfiles", () => {
    it("are excluded from created projects, whatever the package manager", () => {
        for (const name of ["package-lock.json", "bun.lock", "bun.lockb"]) {
            assert.ok(LOCK_FILES.includes(name), `${name} must not be copied into new projects`);
        }
    });
});
