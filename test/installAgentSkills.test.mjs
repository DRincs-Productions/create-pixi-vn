import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getMatchingSkills } from "../dist/steps/installAgentSkills.mjs";

const GENERAL = ["emil-kowalski", "impeccable", "find-skills", "grill-me"];
const GAMEDEV = ["gamedev-disciplines", "gamedev-genres", "gamedev-workflows"];

describe("getMatchingSkills", () => {
    it("returns nothing for a project without Pixi'VN packages", () => {
        assert.deepEqual(getMatchingSkills({ react: "latest" }), []);
    });

    it("adds the general skills to a React Pixi'VN project, without Vercel React best practices", () => {
        const names = getMatchingSkills({ "@drincs/pixi-vn": "latest", react: "latest" }).map((s) => s.name);
        assert.deepEqual(names, ["pixi-vn", ...GENERAL, ...GAMEDEV]);
    });

    it("adds the Roves skills to a Roves project", () => {
        const skills = getMatchingSkills({
            "@drincs/pixi-vn": "latest",
            "@drincs/roves-api": "latest",
            react: "latest",
        });
        assert.deepEqual(
            skills.map((s) => s.name),
            ["pixi-vn", "roves", ...GENERAL, ...GAMEDEV],
        );
        const roves = skills.find((s) => s.name === "roves");
        assert.equal(roves.repository, "DRincs-Productions/roves@latest");
        assert.equal(roves.skills, undefined);
    });

    it("offers the NQTR skills for Time System projects with or without Ink", () => {
        for (const ink of [{}, { "@drincs/pixi-vn-ink": "latest" }]) {
            const skills = getMatchingSkills({ "@drincs/nqtr": "latest", ...ink });
            const nqtr = skills.find((skill) => skill.name === "nqtr");
            assert.equal(nqtr.repository, "DRincs-Productions/nqtr@latest");
            assert.equal(nqtr.skills, undefined);
        }
    });

    it("offers the Inventory skill set including its Ink skill", () => {
        const inventory = getMatchingSkills({
            "@drincs/pixi-vn": "latest",
            "@drincs/pixi-vn-ink": "latest",
            "@drincs/pixi-vn-inventory": "latest",
        }).find((skill) => skill.name === "pixi-vn-inventory");
        assert.equal(inventory.repository, "DRincs-Productions/pixi-vn-inventory@latest");
        assert.equal(inventory.skills, undefined);
    });

    it("adds the Roves skills whenever @drincs/roves-api is installed", () => {
        const names = getMatchingSkills({
            "@drincs/pixi-vn": "latest",
            "@drincs/roves-api": "latest",
            "@tauri-apps/api": "latest",
        }).map((s) => s.name);
        assert.ok(names.includes("roves"));
        assert.ok(!getMatchingSkills({ "@drincs/pixi-vn": "latest", "@tauri-apps/api": "latest" })
            .map((s) => s.name).includes("roves"));
    });

    it("keeps plugin skills before the general ones", () => {
        const names = getMatchingSkills({
            "@drincs/pixi-vn": "latest",
            "@drincs/pixi-vn-ink": "latest",
            "@drincs/pixi-vn-spine": "latest",
        }).map((s) => s.name);
        assert.deepEqual(names, ["pixi-vn", "pixi-vn-ink", "pixi-vn-spine", "pixi-vn-spine-ink", ...GENERAL, ...GAMEDEV]);
    });

    it("adds the Rigby2D skills before Spine and Live2D", () => {
        const skills = getMatchingSkills({
            "@drincs/pixi-vn": "latest",
            "@drincs/pixi-vn-ink": "latest",
            "@drincs/pixi-vn-rigby2d": "latest",
            "@drincs/pixi-vn-spine": "latest",
            "@drincs/pixi-vn-live2d": "latest",
        });
        assert.deepEqual(skills.map((s) => s.name), [
            "pixi-vn", "pixi-vn-ink",
            "pixi-vn-rigby2d", "pixi-vn-rigby2d-ink",
            "pixi-vn-spine", "pixi-vn-spine-ink",
            "pixi-vn-live2d", "pixi-vn-live2d-ink",
            ...GENERAL, ...GAMEDEV,
        ]);
        const rigby = skills.find((s) => s.name === "pixi-vn-rigby2d");
        assert.equal(rigby.repository, "DRincs-Productions/pixi-vn-rigby2d@latest");
        assert.deepEqual(rigby.skills, ["pixi-vn-rigby2d"]);
        assert.ok(!getMatchingSkills({ "@drincs/pixi-vn": "latest", "@drincs/pixi-vn-rigby2d": "latest" })
            .some((s) => s.name === "pixi-vn-rigby2d-ink"));
    });

    it("installs only the selected skill from multi-skill repositories", () => {
        const skills = Object.fromEntries(
            getMatchingSkills({ "@drincs/pixi-vn": "latest", react: "latest" }).map((s) => [s.name, s]),
        );
        assert.deepEqual(skills["impeccable"].skills, ["impeccable"]);
        assert.equal(skills["find-skills"].repository, "vercel-labs/skills");
        assert.equal(skills["grill-me"].repository, "mattpocock/skills");
        assert.equal(skills["emil-kowalski"].skills, undefined);
    });

    it("installs the gamedev disciplines, genres and workflows", () => {
        const skills = Object.fromEntries(getMatchingSkills({ "@drincs/pixi-vn": "latest" }).map((s) => [s.name, s]));
        for (const name of GAMEDEV) {
            assert.equal(skills[name].repository, "gamedev-skills/awesome-gamedev-agent-skills");
        }
        assert.equal(skills["gamedev-disciplines"].skills.length, 15);
        assert.equal(skills["gamedev-genres"].skills.length, 9);
        assert.equal(skills["gamedev-workflows"].skills.length, 5);
        assert.ok(skills["gamedev-genres"].skills.includes("visual-novel"));
    });
});
