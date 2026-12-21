import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import jsxA11y from "eslint-plugin-jsx-a11y";
import tseslint from "typescript-eslint";

/** Builds a no-restricted-imports entry that explains the rule it enforces. */
const ban = (group, message) => ({ group, message });

const noLibTenshi = ban(
  ["@/lib/tenshi", "@/lib/tenshi/*", "**/lib/tenshi", "**/lib/tenshi/*"],
  "Only dal/ files may import lib/tenshi (specs/010-architecture.md, layers).",
);
const noUiLibrary = ban(
  [
    "@radix-ui/*",
    "radix-ui",
    "radix-ui/*",
    "@base-ui/*",
    "@base-ui-components/*",
    "class-variance-authority",
    "cmdk",
    "sonner",
    "vaul",
  ],
  "Only src/components/ui may import the UI library (constitution VI.2).",
);
const noNextLink = ban(
  ["next/link"],
  "Use '@/components/ui/link': the one of Next asks the backend for every page with a link on the screen.",
);
const noFeatures = ban(
  ["@/features", "@/features/*", "**/features/*"],
  "lib/ and components/ui must not depend on features/ (layers: app -> features -> components/ui and lib).",
);
const noApp = ban(["@/app", "@/app/*"], "Nothing imports from app/ (it only holds routes).");
const noAppAndShell = ban(
  ["@/components/shell", "@/components/shell/*"],
  "lib/ must not depend on components/.",
);
const featureInternals = ban(
  ["@/features/*/*", "!@/features/*/server", "!@/features/*/proxy", "@/features/*/*/**"],
  "A feature uses another one only through its index.ts or server.ts (import from '@/features/<name>'), and src/proxy.ts through its proxy.ts.",
);

export default tseslint.config(
  {
    ignores: [
      ".next/**",
      ".next-*/**",
      "coverage/**",
      "node_modules/**",
      "contract/types.generated.ts",
      "next-env.d.ts",
      "playwright-report/**",
      "test-results/**",
      "**/*.generated.ts",
    ],
  },
  ...nextVitals,
  ...nextTypescript,
  ...tseslint.configs.strictTypeChecked.map((config) => ({
    ...config,
    files: ["**/*.{ts,tsx,mts}"],
  })),
  {
    files: ["**/*.{ts,tsx,mts}"],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
      "@typescript-eslint/no-unnecessary-condition": "error",
      "max-lines": ["error", { max: 300, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    files: ["**/*.{jsx,tsx}"],
    rules: { ...jsxA11y.flatConfigs.strict.rules },
  },
  // Layers: app -> features -> components/ui and lib
  {
    files: ["src/lib/**/*.{ts,tsx}"],
    ignores: ["src/lib/**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [noUiLibrary, noFeatures, noApp, noAppAndShell, noLibTenshi] },
      ],
    },
  },
  {
    // lib/tenshi may import its own files (relative imports) and is imported by dal/ only
    files: ["src/lib/tenshi/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [noUiLibrary, noFeatures, noApp, noAppAndShell] },
      ],
    },
  },
  {
    files: ["src/components/ui/**/*.{ts,tsx}"],
    ignores: ["src/components/ui/link.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [noFeatures, noApp, noLibTenshi, noNextLink] },
      ],
    },
  },
  {
    files: ["src/components/shell/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [noUiLibrary, noApp, noLibTenshi, noNextLink] },
      ],
    },
  },
  {
    files: ["src/features/**/*.{ts,tsx}"],
    ignores: ["src/features/*/dal/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [noUiLibrary, noApp, noLibTenshi, noNextLink, featureInternals] },
      ],
    },
  },
  {
    files: ["src/features/*/dal/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [noUiLibrary, noApp, featureInternals] }],
    },
  },
  {
    files: ["src/app/**/*.{ts,tsx}", "src/proxy.ts", "src/instrumentation.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [noUiLibrary, noLibTenshi, noNextLink, featureInternals] },
      ],
    },
  },
  {
    // Generated code is rewritten by `tf generate`: its length is not hand-maintained.
    files: ["src/features/**/*.generated.{ts,tsx}"],
    // They also stay defensive about the wire (a cell never trusts that a field is there).
    rules: {
      "max-lines": "off",
      "@typescript-eslint/no-unnecessary-condition": "off",
      "@typescript-eslint/no-unnecessary-type-conversion": "off",
    },
  },
  {
    // Tests may reach any layer to test it, but never the UI library directly outside components/ui
    files: [
      "**/*.test.{ts,tsx}",
      "test/**/*.{ts,tsx}",
      "e2e/**/*.ts",
      "scripts/**/*.ts",
      "*.config.{ts,mjs}",
    ],
    rules: {
      "no-restricted-imports": "off",
      "max-lines": "off",
      "@typescript-eslint/no-non-null-assertion": "off",
      "@typescript-eslint/no-confusing-void-expression": "off",
      "@typescript-eslint/no-base-to-string": "off",
    },
  },
);
