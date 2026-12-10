---
name: tenshi-frontend-screen
description: Add or change one screen of an existing feature in Tenshi Frontend, following the design system. Use when the user asks for one more page (list, detail, form, wizard, dashboard) inside a module that already exists.
---

# One screen

1. Check the feature exists: `npm run tf -- map`.
2. Plan: `npx tsx scripts/tf.ts generate screen <module>/<name> --kind=list|detail|form|wizard|dashboard --dry-run`.
3. Generate (same command without `--dry-run`). It creates `features/<module>/screens/<name>.tsx`, the route, and adds `title` and `description` to the message files of every active language. Existing files are never overwritten.
4. Fill the `TODO` with components from `components/ui` only (`DataTable`, `PageHeader`, `SectionCard`, form parts). Server Actions check the permission with `can`.
5. Texts go to the messages of the five languages (words: `docs/en/i18n-glossary.md`); `npm run messages` says what is missing. One decision per step in wizards; little text.
6. `npm run tf -- map` and `npm run tf -- check`. The owner approves what is visible before the next one.
