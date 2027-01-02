# Instructions for AI agents

The source of truth is `specs/` (start with `specs/README.md` and `specs/000-constitution.md`). No code without an
approved spec; every visual change waits for the owner's approval.

- Layers (enforced by ESLint): `app` -> `features` -> `components/ui` and `lib`. Only `dal/` imports `lib/tenshi`.
  Only `components/ui` imports the UI library. Links: `@/components/ui/link`, never `next/link` (it preloads every
  page with a link on the screen, and each one costs calls to the backend).
- Never put a secret in the browser; never store a password or a 2FA code; never hard-code a role id.
- No user-facing text in code: message keys in `src/messages` and `src/features/*/messages`. Every change writes its
  texts in the five languages (en, es, pt-BR, zh-CN, ja) with the words of `docs/en/i18n-glossary.md`: one whole
  sentence per key, never pieces joined in code. Dates, numbers and amounts go through `next-intl` or `Intl`.
- Files under 300 lines, strict TypeScript, no `any`. Exact dependency versions; permissive licenses only.
- Nothing personal in the repository: no machine paths, accounts or emails; examples use `example.com`.
- Before finishing: `npm run tf -- check` must pass, and the docs in English and Spanish, the spec and the map say
  what changed, in detail (constitution XIV: the public site and the video tutorials are made from the docs).
- Everything is per project (constitution XIII): a feature says how it is turned on and off and how it behaves with
  and without companies. This is a first release: no notes about older versions, no paths kept for compatibility.
- Clear code over clever code (constitution XV): code a junior developer can read and debug.
- Screens of a backend module: do not write them by hand. `npm run tf -- map`, then
  `npx tsx scripts/tf.ts generate feature <module>` (asks first; `--dry-run` shows the plan), and
  `generate screen <module>/<name>` for one more screen. Never edit `*.generated.*`: change the spec in
  `.tenshi-frontend/specs/` and generate again. Skills: `.claude/skills/tenshi-frontend-*`.
- News by email go only to who said yes: the box of the sign-up and the question exist (`EMAIL.NEWSLETTER.ENABLED` of the
  backend, `docs/en/email-and-announcements.md`). Never add another box, and never one that comes ticked.
- A browser test never assumes the five languages, the main one, the landing nor the words a project may change: it asks `e2e/project.ts` (`needsLanguages`, `MAIN_LANGUAGE`, `LANDING_TYPE`, `phrase`).
- Questions about which options to choose, which plans to offer or how to sell: the guide is in the backend repository,
  `docs/en/BUILD-AND-SELL.md` (`docs/es/` in Spanish), with its skill `tenshi-advisor`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
