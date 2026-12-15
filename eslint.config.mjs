import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Local agent skill folders (gitignored, third-party scripts – not part of the app)
    ".claude/**",
    ".agents/**",
    // Read-only local copy of the template app and plan workspaces (gitignored)
    "winetasting_app/**",
    ".superpowers/**",
  ]),
]);

export default eslintConfig;
