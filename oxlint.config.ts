import { defineConfig } from "oxlint";
import core from "ultracite/oxlint/core";
import react from "ultracite/oxlint/react";
import tanstack from "ultracite/oxlint/tanstack";

export default defineConfig({
  extends: [core, tanstack, react],
  ignorePatterns: core.ignorePatterns,
  options: {
    typeAware: true,
    typeCheck: true,
  },
  rules: {
    // 43 files, 143 errors. Easy/mechanical: convert `function` declarations to `const` arrows; high volume, mostly shadcn + CLI.
    "func-style": "off",
    // 6 files, 21 errors. Easy: move `// Arrange`-style comments onto their own line in tests.
    "no-inline-comments": "off",
    // 30 files, 87 errors. Easy/mechanical: same as func-style for components; high volume, low complexity.
    "react/function-component-definition": "off",
    // 1 file, 1 error. Hard: rewrite the generic class `Table` as a function component without losing typed columns.
    "react/prefer-function-component": "off",
    // 6 files, 20 errors. Easy/medium: drop unnecessary `async` or add `await`; overlaps return-await, common in tests.
    "require-await": "off",
    // 7 files, 11 errors. Easy: add the `u` flag to regexes; watch surrogate-pair behavior.
    "require-unicode-regexp": "off",
    // 4 files, 10 errors. Easy: auto-fixable key sort; fights domain-meaningful key order in fixtures/API payloads.
    "sort-keys": "off",
    // 5 files, 11 errors. Medium: CLI command actions mix implicit `undefined` with explicit returns.
    "typescript/consistent-return": "off",
    // 4 files, 8 errors. Easy/medium: void expressions nested in test `expect` / spy calls.
    "typescript/no-confusing-void-expression": "off",
    // 10 files, 16 errors. Medium: await or `void` fire-and-forget in CLI handlers and tests.
    "typescript/no-floating-promises": "off",
    // 3 files, 6 errors. Medium: Ink onSubmit/onClick returning promises; overlaps strict-void-return.
    "typescript/no-misused-promises": "off",
    // 8 files, 45 errors. Medium: replace `!` with narrowing; dense in windows parsing + tests.
    "typescript/no-non-null-assertion": "off",
    // 1 file, 1 error. Hard: `load()` is untyped `any` passed into `Anchor`; needs a typed storage layer.
    "typescript/no-unsafe-argument": "off",
    // 4 files, 17 errors. Hard: JSON.parse / mock `any` assignments; same untyped storage/test fixtures.
    "typescript/no-unsafe-assignment": "off",
    // 1 file, 1 error. Medium: `createRoot` typed as `any` in frontend bootstrap.
    "typescript/no-unsafe-call": "off",
    // 2 files, 3 errors. Medium/hard: `.root` on `any` plus test mocks; overlaps no-unsafe-call.
    "typescript/no-unsafe-member-access": "off",
    // 3 files, 5 errors. Hard: returning `any` from JSON.parse / SelectInput; needs typed parsers.
    "typescript/no-unsafe-return": "off",
    // 6 files, 17 errors. Hard: unsafe `as` in tests (invalid data) and Table generic inference.
    "typescript/no-unsafe-type-assertion": "off",
    // 9 files, 23 errors. Easy/medium: `||` → `??`; can change `""` / `0` fallback behavior.
    "typescript/prefer-nullish-coalescing": "off",
    // 1 file, 2 errors. Medium: stringify AppleScript interpolated values in windows.ts.
    "typescript/restrict-template-expressions": "off",
    // 6 files, 16 errors. Easy: add `await` on returned promises; auto-fixable, overlaps require-await.
    "typescript/return-await": "off",
    // 16 files, 32 errors. Medium: explicit null/empty checks; easy to get wrong for numbers vs strings.
    "typescript/strict-boolean-expressions": "off",
    // 3 files, 6 errors. Medium: value-returning functions in void Ink handler slots; overlaps no-misused-promises.
    "typescript/strict-void-return": "off",
    // 4 files, 6 errors. Easy: `sort()` → `toSorted()`; confirm callers don't rely on in-place mutation.
    "unicorn/no-array-sort": "off",
    // 2 files, 3 errors. Easy/medium: rewrite `reduce` as `for` loops (Table widths, router aggregations).
    "unicorn/no-array-reduce": "off",
    // 12 files, 12 errors. Medium: rename PascalCase React files to kebab-case and update every import.
    "unicorn/filename-case": "off",
    // 1 file, 1 error. Medium: sidebar uses `document.cookie` (shadcn pattern); needs a storage helper.
    "unicorn/no-document-cookie": "off",
    // 2 files, 2 errors. Easy: if/else → ternary; conflicts with no-nested-ternary.
    "unicorn/prefer-ternary": "off",
  },
});
