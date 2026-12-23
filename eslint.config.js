// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["dist/*", ".expo/*"],
  },
  {
    // Scripts exécutés par Node, jamais intégrés à l’application.
    files: ["scripts/**/*.mjs", "tests/**/*.mjs"],
    languageOptions: { globals: { Buffer: 'readonly' } },
    rules: { 'expo/no-dynamic-env-var': 'off' },
  },
]);
