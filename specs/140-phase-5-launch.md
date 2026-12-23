# Phase 5: Landing and launch (pictures and videos of the real app, the Claude Code plugin)

Status: **steps 3 and 4 approved by the owner on 2026-12-22 and in progress; steps 1 and 2 wait**. The owner wants to
use Tenshi in other projects first and make the pictures and the videos after that. Every step ends in the owner gate:
summary, how it works, the result open locally, approval.

Read first: [000-constitution.md](000-constitution.md), [070-roadmap.md](070-roadmap.md) (phase 5),
[130-phase-4-operations.md](130-phase-4-operations.md). The video plan of the website: `docs/en/VIDEO-GUIDE.md` of
Tenshi-Website. Backend guide: `docs/en/SKILLS.md`.

## 1. Goal and non-goals

**Goal.** Someone who has never heard of Tenshi lands on the website, sees the real app working (pictures and short
videos), understands it in ten minutes (the tour), and starts their own SaaS with AI from Claude Code with two commands
(the plugin). Tenshi is then a framework you install, not two repositories you study.

**Non-goals.**

- A custom domain (d1): the site stays on GitHub Pages as it is.
- The course of ten lessons, the series "Build and sell" and the videos screen by screen: they come after the launch,
  from the same scripts.
- New features of the app. Phase 5 only shows, packs and releases what phases 1 to 4 built.

## 2. Steps

Order: 3, 4, then the owner builds other projects with Tenshi, then 1 and 2.

| Step | What | Gate |
| --- | --- | --- |
| 1 (later) | The demo world in English and Spanish, and the pictures (docs, READMEs, website) | The owner approves the pictures |
| 2 (later) | The short clips and the tour "Tenshi in 10 minutes" | The owner approves the clips and the tour |
| 3 | The Claude Code plugin, the new skill `tenshi-new`, its docs | The owner installs it in an empty folder and starts a SaaS |
| 4 | The launch: the website with everything, the release 2.1.0 of both repos | The owner approves the landing (roadmap gate) |

## 3. Step 1: the demo world and the pictures

### 3.1 The demo world (d2)

The pictures come from the real app (backend and web of `release/2.1.0` and `main`), never from the mock backend of
the tests. A script builds the world from zero, the same one the tutorial of phase 4 uses, made to look real:

- **Two worlds, one per language.** The English pictures show an English world (Luna Bakery, Rivera Garage, Horizon
  Agency, Sun Clinic, North Café); the Spanish pictures show the Spanish one (Panadería Luna, Taller Rivera, Agencia
  Horizonte, Clínica Sol, Café Norte). Same structure, same numbers, so the two sets of pictures match.
- **Everything is complete:** plans with real prices, products, receipts, conversations with the AI that answer with
  sources, credits used over weeks, notices, webhooks with deliveries, the chat of the customers of a company.
- **Emails end in `.example`** (for example `lucia@lunabakery.example`): they look natural and can never reach a real
  person.
- **No junk text.** Before saving each picture, the script reads the text on the screen and stops if it finds a word
  of test data (`asd`, `test`, `lorem`, `foo`, `Persona01`, `xxx`, an id or a token). The pictures of the template
  gallery, which show `Persona45` from the mock backend today, get real names too.

### 3.2 The pictures (d3, d4)

- **Where:** the home of the website (one large picture and one per feature), each page of the Frontend docs that
  describes a screen (one or two pictures, at the top), and the two READMEs (a strip of four pictures).
- **How:** desktop 1440×900 and phone 390×844; the docs show the light theme; the home of the website shows the dark
  or the light picture, the same as the visitor's theme. WebP, at most 300 KB each.
- **One command retakes them all** (`npm run tf -- docs screens`), in both languages, so a change in a screen is one
  run. The check that they are up to date runs when a phase closes, not on every push (the gallery check failed CI on
  2026-12-22 for that reason).
- The pictures live in the Frontend repository (`docs/assets/screens/<page>-<lang>-<theme>.webp`); the website copies
  them when it builds, as it already copies the docs.

## 4. Step 2: the clips and the tour (d5, d6)

- **Clips:** 8 short videos of 10 to 30 seconds, without sound, that loop: signing in with 2FA, a plan and its prices,
  a checkout in the sandbox, the AI chat with its sources, credits and their history, a role that cannot see more than
  its level, a webhook and its delivery, the chat of the customers of a company. MP4 with a still picture for slow
  connections, at most 3 MB each, on the home and on their docs page.
- **The tour "Tenshi in 10 minutes"** in English and in Spanish, with the chapters of the video guide (what Tenshi is,
  the shape of your SaaS, plans and payments, AI with credits, commands, prompts and agents, go live). The screen is
  recorded by a script from the demo world, so it can be recorded again when the app changes. Captions in both
  languages. The voice: d6.
- **Where:** the clips in the website repository; the tour on YouTube, uploaded by the owner (prepared for the owner: the
  file, title, description with chapters, and thumbnail, from the templates of the video guide). The home embeds it.

## 5. Step 3: the Claude Code plugin (d7, d8)

- **One marketplace, `tenshi`, in the Backend repository**, with two plugins:
  - `tenshi`: the skills of the backend (`tenshi-advisor`, `tenshi-init`, `tenshi-saas-shape`, `tenshi-billing-setup`,
    `tenshi-payments-setup`, `tenshi-ai-setup`, `tenshi-languages`, `tenshi-module`, `tenshi-feature`, `tenshi-verify`,
    `tenshi-upgrade`) and the new `tenshi-new`;
  - `tenshi-frontend`: the skills of the web (`contract`, `feature`, `screen`, `ui-check`, `review`).
- **No copies.** Each plugin is read from its own repository (the same `.claude/skills` the project already uses), so a
  skill is changed in one place.
- **Install:** `/plugin marketplace add fabian7593/Tenshi-Backend`, then `/plugin install tenshi@tenshi` (and
  `tenshi-frontend@tenshi` for the web).
- **`tenshi-new` (new skill):** "I want a SaaS for X". It asks the name, the folder and **whether they want the web of
  Tenshi or only the backend, always recommending the web** (d11); it clones the newest published version of each one,
  installs them, and hands over to `tenshi-advisor` (which model, plans, AI) and `tenshi-init` (database, modules,
  first administrator). It never asks for a password in the chat and never writes a secret in a command.
- **Checked** with Claude Code's own plugin validation, and tried by the owner in an empty folder (step 3 gate).

## 6. Step 4: the launch (d9, d10)

- **The website:** a section "Start in two commands" with the plugin. The pictures, the clips and the tour join it with
  steps 1 and 2.
- **Release 2.1.0:** `release/2.1.0` of the backend merged into `main`; the tag `v2.1.0` on the backend and the web; a
  GitHub release with the notes of the `CHANGELOG`. The marketplace points at the tag, so a plugin install is always a
  released version.
- Everything pushed only with the owner's approval (as in every phase).

## 7. Docs

- Backend `docs/en|es/SKILLS.md`: a section "Install the plugin" with the two commands and `tenshi-new`; the
  "Command / Prompt / Agent" tabs keep their place.
- Frontend: the pictures at the top of each page that describes a screen; a line in `docs/en|es/README.md` saying how to
  retake them.
- Website: `docs/en|es/VIDEO-GUIDE.md` updated (the clips, the recorded tour, the voice chosen in d6).
- Both READMEs: the strip of pictures and the two commands of the plugin.

## 8. Tests

- The screens script: it stops on junk text, on an error in the console, on a failed request or on a picture larger
  than its budget.
- The plugin: the manifest check, and `tenshi-new` run end to end in an empty folder of the test machine.
- The website: build, every link and every picture found, both languages.

## 9. Decisions

| # | Decision | State |
| --- | --- | --- |
| d1 | No custom domain: the site stays on GitHub Pages as it is | Owner, 2026-12-22 |
| d2 | Pictures and videos from the real app with a clean world, no test data | Owner, 2026-12-22 |
| d3 | The plugin and the skills, so Tenshi is a framework of SaaS with AI | Owner, 2026-12-22 |
| d4 | Two demo worlds (English and Spanish), emails in `.example`, the junk-text check | Waits: after the owner uses Tenshi in other projects |
| d5 | 8 clips without sound, plus the tour of 10 minutes in English and Spanish | Waits: after the owner uses Tenshi in other projects |
| d6 | The voice of the tour: a free voice that runs on this computer (Piper, installed in `J:`), kept apart from the screen, so the owner's own voice can replace it later without recording the screen again | Waits: after the owner uses Tenshi in other projects |
| d7 | One marketplace in the Backend repository with two plugins read from their repositories, no copies | Owner, 2026-12-22 |
| d8 | The new skill `tenshi-new` to start a SaaS from zero | Owner, 2026-12-22 |
| d9 | Release 2.1.0: merge into `main` and tag `v2.1.0` on both repositories | Owner, 2026-12-22 |
| d11 | `tenshi-new` and `tenshi-init` ask whether they want the web template or only the logic of the backend, and always recommend the template | Owner, 2026-12-22 |
| d10 | The check that the pictures are up to date runs when a phase closes, not on every push | Owner, 2026-12-22 |

## 10. Status notes

- 2026-12-22: draft written after the owner's answers (no domain; pictures and videos of the real app without test
  data; the plugin and the skills).
- 2026-12-22: the owner approved d7 to d10 and moved the pictures and the videos to after the first real projects. Asked
  also for an analysis of what is missing to start using Tenshi: a project made from zero in an empty folder.
- 2026-12-22: a barber shop made from zero in an empty folder, with two companies. What was missing and is done:
  - **Security:** a row could point to a row of another company (an appointment with the service of somebody else).
    `GenericRepository` refuses it now (`TenantReferences.ts`), tried with two real companies.
  - **The installers:** `--port`, `--web-url` and `--timezone` in the backend; `--backend-env`, `--tagline` and the sample
    file in the web. Before, another port meant seven settings by hand, every date was in UTC, and the customers saw the
    brand of Tenshi in the sign-in and in the emails.
  - **The generator of the web:** one screen per table, links by name, calendars, decimals, long texts and fixed values; it
    does not wait for answers without a terminal, keeps the line endings of a Windows clone and formats what it writes.
  - **Docs:** the plugin, the web or only the backend, and how a project gets the next versions (backend
    `UPGRADING.md`, section 17).
  - Left out on purpose: the generator of the backend has no field with fixed values (use `string` and validate) and its
    `date` always has the hour; the labels of a new table start in English and are translated by hand or by the skill.
