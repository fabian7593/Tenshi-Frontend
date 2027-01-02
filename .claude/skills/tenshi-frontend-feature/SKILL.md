---
name: tenshi-frontend-feature
description: Build the screens of a backend module in Tenshi Frontend. Use when the user asks for a new module, list, CRUD, detail or dashboard screen for a backend module. Reads the map and the contract, asks what the screen is for, runs `generate feature`, adjusts with a spec file, adds hand-written pieces only where needed, runs `check`.
---

# Feature of a backend module

Every step is a command that also works by hand.

1. Know what exists: `npm run tf -- map` then read `.tenshi-frontend/map.md`. If the backend changed, use the `tenshi-frontend-contract` skill first.
2. Know who can see it: `npm run tf -- roles` (reads the development super admin from `.env.local`; never pass credentials as arguments). It writes `.tenshi-frontend/roles.json`; the generator then lists the roles that hold each `x-permission`.
3. **Ask the person** (do not guess): what the screen is for (`read-only`, `detail`, `dashboard`, `crud`, `wizard`; read-only uses only GET), which operations, the area (`app`: the daily work of who uses the product; `org`: the settings of a company; `platform`: who runs the SaaS. Recommend `app` when each company or person has its own rows, which is what the command proposes), its icon (`--icon=`: propose one that says what the table is; `docs/en/generator.md` has the names), who sees it, the columns.
4. Plan without writing: `npx tsx scripts/tf.ts generate feature <module> --kind=<kind> --area=<area> --defaults --dry-run`. (`npm run` swallows some flags on Windows PowerShell; `npx tsx scripts/tf.ts` does not.)
   A module with several tables gives one screen per table; name a table instead of the module to get only that one.
5. Generate: the same command without `--dry-run`. Answers are saved in `.tenshi-frontend/specs/<module>.json`; regenerate later with `--spec=.tenshi-frontend/specs/<module>.json`.
6. `crud` also generates the create and edit forms, the detail page (`/[id]`, needs the contract `GET .../get`), the delete confirmation, and hides each piece without its permission; `detail` generates the detail page. A link to another table (`x-relation`) is chosen by name, a `date` opens a calendar without a time and a `date-time` one with it, an `enum` shows its values in words, and an `x-list` offers the options of Platform › Lists. If the person wants a field with options that the contract does not have, ask **who decides them** (the program, whoever runs the SaaS, or each company: `docs/en/lists.md`) and change the backend first with `tenshi-feature`. The shared sentences come translated. The words of the module (labels from the contract `x-label`/`title`, help) start in English in every active language: translate the ones `npm run messages` lists, in `messages/<language>.json` (never rewritten), with the words of `docs/en/i18n-glossary.md`. Only `*.generated.*` files are rewritten. Put business rules and hand-written UI in other files; never edit generated ones.
   The menu marks the section also in the pages inside it, by itself. A notice of the module needs no screen: the Notifications screen lists the ones its backend declares.
7. Run `npm run tf -- map`, then `npm run tf -- check`. Show the screen to the owner (visual approval) before moving on.

Never: text in code (messages in the files of every active language), role ids, secrets in the browser.
