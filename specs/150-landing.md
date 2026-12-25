# The landing page (Tenshi Frontend 2.2)

Status: **asked by the owner on 2026-12-22; the design waits for the owner's approval** (constitution X). It needs Tenshi
Backend 2.2 only for the forms (the optional module `leads`); everything else works with 2.1.

Read first: [000-constitution.md](000-constitution.md), [020-security.md](020-security.md),
[040-design-system.md](040-design-system.md), [090-configuration-and-templates.md](090-configuration-and-templates.md).

## 1. Goal and non-goals

**Goal.** A SaaS made with Tenshi can have a public page at its own address that says what it sells and lets people start.
The project is asked whether it wants one (an internal system says no), a kind of landing is recommended from the kind of
product, and the page that comes out looks designed for that product: strong type, one idea at a time, a piece of the real
interface instead of stock pictures. The pieces are ready-made (a **feature**); a **skill** asks and writes the words.

**Non-goals.**

- A page builder or an editor in the app: the landing is configured with files, like the rest of the look.
- A blog, a help center or more public pages. The price page and the legal pages already exist and the landing links to them.
- Visit statistics, cookies of third parties, chat bubbles. The landing sets no cookie but the language of the visitor.
- A landing for the companies that use the SaaS: at the own domain of a company nothing speaks about the SaaS (spec 020, 8.3).
- Capturing contacts without the module `leads`: a form that goes nowhere is worse than no form.

## 2. The four kinds

| `TYPE` | For | Main button | It opens with | Sections by default |
| --- | --- | --- | --- | --- |
| `self-service` | People buy alone and the prices are public | Create your account | The product: a window of the app on a field of the brand color (`window`) | benefits, steps, plans, questions, closing |
| `demo` | Expensive, or bought by companies that talk first | Ask for a demo | A statement across the page and who may do what (`statement`) | steps, audience, security, questions, form |
| `ai` | The product is what its AI does | Create your account | A real question, its answer and the source it came from (`conversation`) | benefits, plans, questions, closing |
| `waitlist` | It is not ready yet | Join the list | One sentence and one field on the brand color (`poster`) | none |

The four must not look like one page with other words. Each kind has its own **look** (chosen in `plan.ts`, drawn in `landing.css`): the opening, how the lists
are drawn, how the page ends.

| | `self-service` | `demo` | `ai` | `waitlist` |
| --- | --- | --- | --- | --- |
| Type | Display, large | The text font, very large and light | Display, medium; the question is the largest text | Display, as large as the screen allows |
| Lists | Cards with a piece of the interface | A sheet of rows with thin lines, no cards | Numbered like the citations of an answer | — |
| Accent color | A field behind the product and the end of the page | Only the button and what each role can change | The highlighted source | The whole page |
| Motion | The window and its rows arrive | None but the lines | The answer is written and its source lights up | A disc rises once |

## 3. Configuration

`LANDING` in `tenshi-frontend-config.json` (spec 090, section 1), validated with the same schema as the rest and offered by the
editor through the JSON Schema:

| Key | Values |
| --- | --- |
| `LANDING.ENABLED` | `false` (default): `/` goes to the sign-in or to the app, as always. `true`: `/` shows the landing to who has no session |
| `LANDING.TYPE` | `"self-service"` (default), `"demo"`, `"ai"`, `"waitlist"` |
| `LANDING.HERO` | `"auto"` (default, the one of the type), `"window"`, `"statement"`, `"conversation"`, `"poster"` |
| `LANDING.SECTIONS` | The sections between the opening and the end of the page, in order, out of `benefits`, `steps`, `example`, `audience`, `plans`, `security`, `questions`, `form`, `closing`. Without it, the ones of the type |
| `LANDING.IMAGE` | A picture of `/public` for the links people share (1200 x 630). Without it, the icon of the app |

`config check` refuses: a section twice; `form` missing where the main button needs it (`demo` and `waitlist`, unless the opening
is the `poster`, which carries the field); `example` together with the `conversation` opening (the same example twice).

**The words live apart**, one file per language: `content/landing/<language>.json` (d1). `config check` validates them (which key,
what is wrong), and says which sections of the configuration have no words. A section without words is left out of the page.
`{name}` in them is `BRAND.NAME`.

The languages with a file are the languages of the landing. A visitor whose language has none reads the default language, and the
page says so to screen readers (`lang`). A project without any file shows the **sample words** of its kind, in the five languages:
neutral sentences that make no claim. While the samples are shown, `config check` warns and search engines are told not to list
the page (d4).

How each thing is turned on and off (constitution XIII):

| | What happens |
| --- | --- |
| `LANDING.ENABLED: false` | Nothing changes: no page, no address, no words loaded |
| A session | `/` goes to the app, as today |
| The own domain of a company | The sign-in with its brand, as today |
| Module `leads` off (or a backend without it) | No form: the button says "Create your account" |
| Registration off | The button says "Sign in" |
| Module `billing` off, or no public plan | No prices section and no link to it |
| One language | No language menu, no addresses per language |
| With or without companies (`TENANCY`) | The same page: it speaks about the product, not about the account |

## 4. The page

- **Header:** the logo, up to three links to the sections that exist, the language, light or dark, "Sign in" and the main button.
  Under 1024 px everything but the logo goes into a menu that works without JavaScript (`<details>`), with the main button first.
- **Opening** (`window`, `statement`, `conversation`, `poster`): the one `h1`, one sentence, the main button. The picture is made
  with the components of the app and with words of the project (`preview`, `access`, `example`): it is marked **Example** and is
  one picture for a screen reader, with a text that says what it shows.
- **Sections:** small server components. The one of the prices draws the real plans of `GET /plans` with the same cards as
  `/pricing`: an amount is never typed.
- **Questions:** native `<details>`, one heading each, open with the keyboard and with find-in-page.
- **Footer:** the name and its sentence, the prices (not in a `waitlist`: nothing is for sale yet), the terms and privacy pages
  (`LEGAL`) and the languages as links.

It must hold any brand color, light and dark, from 320 to 2560 px (looked at from 360 to 1920), long Portuguese and short
Japanese. Text on the brand color always uses `--accent-contrast` without transparency, so its contrast is the one `config check`
measures.

**A title never has a word cut in two.** The words are the project's, and «Administración» needs half as much again as «Everything».
The server says how wide the longest word is (`title-width.ts`, measured with the title font) and the letters get smaller only
when it does not fit in its column (`--lp-wide` and `--lp-room` in `styles/base.css`), with no code in the browser.

### 4.1 Addresses and search engines (d5)

Everywhere else the address never carries the language (spec 090, section 8). A search engine sends no language and keeps no cookie,
so it would only ever read the default one. The landing is the one page with **an address per language**: `/` (the language of the
visitor) and `/es`, `/pt-BR`, `/zh-CN`, `/ja`, `/en` (always that one, and the visitor keeps it for the rest of the visit).

- The proxy recognizes `/<language>` only while the landing is on, at the main address, for a language of the project, and draws
  `/` in that language. Any other time it is an address that does not exist (404).
- `canonical` is the address of the language on the page; the default language is `/`. `hreflang` lists every language with
  words, and `x-default` is `/`.
- One `h1`; title, description, Open Graph (`og:locale` and its alternates) from the words of the project. Listed by search engines
  only when the words are the project's own.

### 4.2 Speed (d6)

- Rendered on the server for each request, like every page (the nonce, the theme, the language). Sections have no code in the
  browser but the prices (choosing monthly or yearly) and the form. Motion is CSS.
- The landing is a **document of its own**: it carries its own texts and not the ones of the whole app (420 KB in English), and
  who leaves it loads the next page whole. `src/app/layout.tsx` asks `landingMessages()`.
- No picture is downloaded but the logo. The two fonts are the ones of the app.
- **It comes in through the narrow doors of the features** (d11): `@/features/billing/server` and not `@/features/billing`. A visitor
  downloads 351 KB of compressed JavaScript instead of 656 (demo, first visit); about 12 KB are of the landing, the rest is
  React, Next.js and what the root of the app needs. `src/features/landing/weight.test.ts` keeps it so.

## 5. The forms and the contacts

`POST /leads` (public, with the API key, limited per visitor): `kind` (`demo`, `waitlist`), `email`, `name`, `company`, `message`,
`language` and `website`.

- **What is asked:** the waiting list, only the email. A demo, the email and the name; the company and the message are optional.
- A Server Action validates with zod and calls the backend from the server. It works without JavaScript.
- **Robots:** `website` is a field that people never see (out of the screen, out of the keyboard and of screen readers, without
  autofill). It travels to the backend, which drops the row and answers the same. The web does not decide.
- The answer is always the same thank-you, in the place of the form: nobody learns whether an email was already there.
- Errors: under each field; too many attempts and a backend that does not answer have their own sentence, and what was typed stays.
- One line says what the email is for and links to the privacy page.
- Whether the module is on is read from `leads` of `GET /app/capabilities`. Missing or `false`: there is no form (d8). A backend
  that does not answer at that moment has not said it: the form stays, and if it cannot be sent it says so and keeps what was typed.

**`/platform/leads`** (module `leads`, permission `lead.get_all`): who wrote, newest first. Search, filters by kind and by status
(new, contacted, won, lost), and a panel with the message, the status and the notes of the team (`lead.update`). Delete
(`lead.delete`) removes the personal data for good and asks first.

## 6. The skill and the commands

- `npm run tf -- landing --type=<type>`: turns the landing on in the configuration and writes `content/landing/<language>.json` with
  the sample words of that kind, ready to be replaced. It never overwrites a file. `--hero=`, `--sections=`, `--off`.
- `npm run tf -- init --landing=<type|none>`: the same question in the installer (the answer by default is `none`).
- `npm run tf -- config check` validates the configuration and the words.
- The skill `tenshi-frontend-landing` asks what is sold, to whom, how people buy, what it does better and whether it is ready;
  recommends a kind and says why; writes the words with the answers; runs the check. It never invents a customer, a number, an
  award or a testimonial: what is missing is asked, or its section is left out.

## 7. Security

- Nothing of the backend but the plans reaches the page. The words are read on the server from a fixed folder, with a language
  of the project as the only variable part of the name, up to 100 KB, and drawn as text (never as HTML).
- The header with the language of the address is one of the headers only the proxy may write: a copy sent by a visitor is dropped.
- The form: section 3 of spec 020 (origin, zod, the IP of the visitor for the limits). An email never goes into an address nor
  into a log.
- Who may read the contacts is checked in the menu, in the page, in each action and in the backend.

## 8. Tests

- `src/lib/frontend-config/landing.test.ts`: the block, its defaults and each refused combination.
- `src/features/landing/*.test.ts`: the samples (same keys in the five languages, valid, without claims, for the four kinds), the
  sections that are shown and left out, the main button in each combination of modules, the addresses and the metadata.
- `src/lib/proxy/landing.test.ts`: `/es` with the landing on and off, at the domain of a company, with a session, and the header.
- `src/features/leads/**/*.test.ts(x)`: the form, the public action (fields, robots, limits), the rows, the permission of each action.
- `scripts/cli/landing.test.ts`: `landing`, `config check` and `init` with a landing.
- `e2e/landing.spec.ts`: axe in light and dark, one `h1` and no horizontal scroll at 360, 390, 768, 1440 and 1920, no word of a title
  cut in two from 360 to 2560 (the samples and a long word), the addresses, the menu of a phone and the form. axe leaves text of the color of its background undecided instead of refusing it, so there is one more
  check for that. The kind is part of the build, so it runs once per kind with
  `TENSHI_FRONTEND__LANDING__ENABLED=true TENSHI_FRONTEND__LANDING__TYPE=<kind> npm run e2e -- e2e/landing.spec.ts`. The usual run
  checks that nothing changes without a landing, and `/platform/leads`.

## 9. Decisions

| # | Decision | Why |
| --- | --- | --- |
| d1 | The options in `tenshi-frontend-config.json`, the words in `content/landing/<language>.json` | The configuration travels inside the code of every page of the app: a landing in five languages would add about 25 KB to all of them. It is the pattern of the legal texts (`content/legal`), and a translator opens one file |
| d2 | Off by default | Most of the first projects are tried before they are sold, and an internal system never wants one. `tenshi-new` and `init` ask |
| d3 | The type chooses the opening and the sections; both can be changed | One answer gives a finished page; who wants another order writes it |
| d4 | Sample words without claims, never listed by search engines | A new project must see a page that looks finished without publishing promises nobody made |
| d5 | An address per language, only here | See 4.1. A path and not `?lang=`: Google recommends against the parameter, and a path can be shared and read aloud |
| d6 | A document of its own | See 4.2. The alternative, a second root layout, would move every route of the app |
| d7 | The pictures are pieces of the interface with words of the project | A stock picture says nothing. Three rows of the real product say what it is before the text is read |
| d8 | Without the module `leads` the button creates an account | A visitor must never fill in a form that goes nowhere. An older backend does not say `leads`, and it counts as off |
| d9 | No `sitemap.xml` nor `robots.txt` | The repository has none, and the few public pages link to each other. A project that wants them adds the two files of Next.js |
| d10 | No testimonials, logos of customers nor counters among the sections | They are the first thing people fill with invented data. A project with real ones writes its own section |
| d11 | The landing never imports the `index.ts` of `auth`, `billing` or `legal`, nor the one of the shell | The browser receives every client component behind a door, used or not: through those four the landing carried 120 of them (the editor of the plans, the chat, the table of the companies) and it needs 45 |

## 10. Status notes

- 2026-12-22: spec and first version. The owner approves the design with the pictures of the four kinds.
