import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import tseslint from "typescript-eslint";

export default defineConfig([
  globalIgnores([
    ".next/**",
    "node_modules/**",
    ".agents/**",
    "coverage/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
  ]),
  ...nextVitals,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/ban-ts-comment": [
        "error",
        { "ts-ignore": true, "ts-nocheck": true, "ts-expect-error": "allow-with-description" },
      ],
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  // Boundary 1: src/lib must remain pure and import nothing from modules, platform, or app.
  {
    files: ["src/lib/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["@/modules/*", "@/modules/**"], message: "src/lib must not import from modules (TRD §3)." },
            { group: ["@/platform/*", "@/platform/**"], message: "src/lib must not import from platform (TRD §3)." },
            { group: ["@/app/*", "@/app/**"], message: "src/lib must not import from app (TRD §3)." },
            { group: ["mongoose", "mongodb", "next/*"], message: "src/lib must stay pure with no framework/DB imports." },
          ],
        },
      ],
    },
  },
  // Boundary 2: App routes & pages call modules only via modules/<name>/index.ts (no direct model/repo/service).
  {
    files: ["src/app/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "@/modules/*/model",
                "@/modules/*/model.*",
                "@/modules/*/repo",
                "@/modules/*/repo.*",
                "@/modules/*/service",
                "@/modules/*/service.*",
              ],
              message: "Import modules only through @/modules/<name> (index.ts) (TRD §3).",
            },
          ],
        },
      ],
    },
  },
  // Boundary 3: Only repo.ts touches module models directly (cross-module or intra-module).
  {
    files: ["src/modules/**/*.{ts,tsx}"],
    ignores: ["src/modules/*/repo.ts", "src/modules/*/model.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["./model", "./model.*", "@/modules/*/model", "@/modules/*/model.*"], message: "Only repo.ts may import models (AGENTS.md & TRD §3)." },
            { group: ["@/modules/*/repo", "@/modules/*/repo.*"], message: "Call other modules via their index.ts service exports (TRD §3)." },
          ],
        },
      ],
    },
  },
]);
