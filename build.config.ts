import { defineBuildConfig } from "unbuild";

export default defineBuildConfig({
    entries: ["src/index", "src/steps/installPlugins", "src/steps/addPlugins", "src/steps/installAgentSkills", "src/utils/roves", "src/utils/pkg-utility", "src/utils/package-manager", "src/steps/applyPackageManager", "src/utils/placeholders", "src/utils/projectConfig"],
    clean: true,
    rollup: {
        inlineDependencies: true,
        esbuild: {
            target: "node18",
            minify: true,
        },
    },
    alias: {
        // we can always use non-transpiled code since we support node 18+
        prompts: "prompts/lib/index.js",
    },
});
