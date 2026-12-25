import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

export default [
    { ignores: ["build"] },
    js.configs.recommended,
    reactHooks.configs.flat.recommended,
    {
        files: ["**/*.{js,jsx}"], // .jsx is skipped unless it's named here
        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "module",
            globals: globals.browser,
            parserOptions: { ecmaFeatures: { jsx: true } },
        },
    },
    { files: ["*.config.js", "api/**"], languageOptions: { globals: globals.node } },
    { files: ["src/service-worker.js"], languageOptions: { globals: globals.serviceworker } },
    { files: ["e2e/**"], languageOptions: { globals: { ...globals.node, ...globals.serviceworker } } }, // parts of a test run in the browser
];
