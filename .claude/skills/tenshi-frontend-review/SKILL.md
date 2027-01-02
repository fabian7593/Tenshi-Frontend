---
name: tenshi-frontend-review
description: Review a phase of Tenshi Frontend against the specs and the constitution, as an independent reviewer. Use when a phase or a feature is finished, before the commit.
---

# Review

Do not review your own work in the same context; start from the diff and the specs.

1. Read `specs/000-constitution.md`, the spec of the phase (`specs/phases/`) and `specs/070-roadmap.md`.
2. See the change: `git status` and `git diff`.
3. Check: layers (ESLint passes), no secrets or machine paths, no text in code, the five languages complete and with the words of `docs/en/i18n-glossary.md`, permissions checked in every Server Action, files under 300 lines, tests for what was added.
4. Run: `npm run tf -- check` and `npm run e2e` (Chromium). A new browser test reads the project from `e2e/project.ts`: its languages (`needsLanguages`, `MAIN_LANGUAGE`), its landing (`LANDING_TYPE`, `hasOwnLanding`) and a sentence it may have changed (`phrase`); it never assumes them.
5. When a phase closes, and always before a version is published: `npm run tf -- docs screenshots --check`. If the gallery of the templates is older than the code, take the pictures again with `npm run tf -- docs screenshots` and look at them. The CI does not ask for it on every push; the release does.
6. Report findings by severity with file and line. Do not fix what the owner has not asked for.
