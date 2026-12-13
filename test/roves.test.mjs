import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { isRovesProject, readProjectDependencies } from "../dist/utils/roves.mjs";

const templates = path.resolve("templates/react");

describe("isRovesProject", () => {
    it("detects Roves in every React template that installs @drincs/roves-api", () => {
        for (const name of fs.readdirSync(templates)) {
            const dependencies = readProjectDependencies(path.join(templates, name));
            if (!dependencies) continue;
            assert.equal(isRovesProject(dependencies), "@drincs/roves-api" in dependencies, name);
            if ("@drincs/roves-api" in dependencies) assert.equal(dependencies["@drincs/roves-api"], "latest", name);
        }
        assert.equal(isRovesProject({ "@drincs/roves-api": "latest", "@tauri-apps/api": "latest" }), true);
        assert.equal(isRovesProject({ "@tauri-apps/api": "latest" }), false);
    });
});
