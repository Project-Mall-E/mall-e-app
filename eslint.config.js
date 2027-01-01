// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require("eslint-config-expo/flat");
const tseslint = require("@typescript-eslint/eslint-plugin");
const reactPlugin = require("eslint-plugin-react");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["dist/*", "supabase/functions/**"],
  },
  {
    files: ["**/*.test.{ts,tsx,js}", "jest.setup.js", "jest.setupAfterEnv.js"],
    languageOptions: {
      globals: {
        jest: "readonly", describe: "readonly", it: "readonly", test: "readonly",
        expect: "readonly", beforeEach: "readonly", afterEach: "readonly",
        beforeAll: "readonly", afterAll: "readonly",
      },
    },
  },
  {
    files: ["scripts/**/*.js"],
    languageOptions: { globals: { __dirname: "readonly" } },
  },
  {
    // React Compiler rules that arrived with a newer eslint-plugin-react-hooks. The app does
    // not use the compiler, and the code predates them.
    files: ["**/*.{js,jsx,ts,tsx}"],
    rules: {
      "react-hooks/refs": "off",
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/preserve-manual-memoization": "off",
    },
  },
  {
    // A console warning or error is seen by nobody in a release build: use reportError.
    files: ["App.tsx", "src/**/*.{js,jsx,ts,tsx}"],
    ignores: ["src/lib/errorReporting.ts", "src/**/*.test.{ts,tsx}", "src/testUtils/**"],
    rules: {
      "no-console": ["error", { allow: ["debug", "info", "log"] }],
    },
  },
  {
    plugins: {
      "@typescript-eslint": tseslint,
      react: reactPlugin,
    },
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
      // .agents/react-native-skills: avoid { value && <Node />} when value can be 0 or ""
      "react/jsx-no-leaked-render": ["warn", { validStrategies: ["ternary", "coerce"] }],
    },
  },
]);
