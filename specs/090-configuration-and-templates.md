# Configuration, templates and the installer

The owner's rule: **a project built on Tenshi Frontend changes its look and its behavior from one place, without
rewriting screens**, the same way the backend is configured with `tenshi-config`. What the front end shows always
follows what the backend really offers.

## 1. One configuration file: `tenshi-frontend-config.json` (the same idea as the backend's `tenshi-config.json`)

The owner asked for the same shape as the backend, so a person who knows one knows the other:

| | Backend | Frontend |
|---|---------|----------|
| File | `tenshi-config.json` | `tenshi-frontend-config.json` |
| Sections and keys | `UPPER_SNAKE_CASE` (`SERVER.PORT`) | the same (`LAYOUT.MOBILE_NAVIGATION`) |
| One file per environment | `tenshi-config.<env>.json` with `TENSHI_ENV` | `tenshi-frontend-config.<env>.json` with `TENSHI_FRONTEND_ENV` |
| Override one key from the environment | `TENSHI__SECTION__KEY` | `TENSHI_FRONTEND__SECTION__KEY` |
| Check | `npm run tenshi config check` | `npm run tf -- config check` (alias of `doctor`) |
| Editor help | — | `tenshi-frontend-config.schema.json` (JSON Schema: autocomplete and errors while typing) |

One difference on purpose: **this file never holds secrets**. Part of it reaches the browser, so the API key and the
session keys live only in the environment (`.env.local` or the hosting variables); `config check` refuses a key that
looks like a secret. Validated with zod at build and at start, from the same schema that produces the JSON Schema.

```json
{
  "$schema": "./tenshi-frontend-config.schema.json",
  "BRAND": {
    "NAME": "Acme",
    "LOGO": "diamond",
    "TEMPLATE": "neon",
    "COLORS": {
      "DARK": { "ACCENT": "#38bdf8", "ACCENT_2": "#3b82f6", "ON_ACCENT": "auto" },
      "LIGHT": { "ACCENT": "#0369a1" }
    },
    "RADIUS": "md",
    "DENSITY": "comfortable",
    "FONTS": { "SANS": "inter", "DISPLAY": "unbounded" }
  },
  "THEME": { "MODE": "system", "USER_CAN_CHANGE": true },
  "LAYOUT": {
    "MOBILE_NAVIGATION": "tabs",
    "SIDEBAR": { "COLLAPSIBLE": true, "START_COLLAPSED": false },
    "BREADCRUMB": true,
    "COMMAND_PALETTE": true,
    "LANGUAGE_SWITCHER": true,
    "TOPBAR": { "SEARCH": false, "THEME": false, "LANGUAGE": false }
  },
  "FEATURES": {
    "REGISTRATION": "auto",
    "PASSWORD_RECOVERY": "auto",
    "TWO_FACTOR": "auto",
    "SOCIAL_SIGN_IN": "auto",
    "NEWS_PREFERENCES": "auto",
    "SESSIONS_PAGE": true,
    "PRIVACY_PAGE": true
  },
  "I18N": { "DEFAULT_LOCALE": "en", "LOCALES": ["en", "es", "pt-BR", "zh-CN", "ja"] }
}
```

| Key | Values |
|-----|--------|
| `BRAND.LOGO` | `"diamond"` (the Tenshi mark) or a path in `/public` |
| `BRAND.TEMPLATE` | `"neon"`, `"halo"`, `"ink"` or `"custom"` (section 3) |
| `BRAND.COLORS` | Optional overrides of the template, per theme |
| `BRAND.RADIUS` | `"none"`, `"sm"`, `"md"`, `"lg"`, `"full"` |
| `BRAND.DENSITY` | `"compact"`, `"comfortable"` |
| `BRAND.COLORS.*.ON_ACCENT` | Color of the text and icons on the accent (buttons, badges): `"auto"` (default) picks black or white, whichever has the higher contrast with the accent; a color forces it, and `config check` warns if it fails WCAG AA |
| `THEME.MODE` | `"system"` (follows the device), `"light"` or `"dark"` |
| `THEME.USER_CAN_CHANGE` | `true` shows the theme switcher and saves the choice of each person; `false` fixes `THEME.MODE` for everybody: no switcher, and the saved preference is ignored |
| `LAYOUT.MOBILE_NAVIGATION` | `"tabs"` (bottom tab bar) or `"drawer"` (left hamburger menu) |
| `LAYOUT.TOPBAR.*` | `SEARCH`, `THEME`, `LANGUAGE`: whether each extra sits in the top bar (default `false`: only the company, the credits, the notifications and the account). Out of the bar it still works: the search at the top of the menu and `Ctrl+K`, the theme and the language in the account menu and in Preferences |
| `FEATURES.*` | `"auto"` follows the backend; `false` hides it even if the backend offers it; `true` only where the web alone decides (pages that need nothing from the backend) |
| `I18N.LOCALES` | The languages of the web, out of `en`, `es`, `pt-BR`, `zh-CN`, `ja` (section 8). With one, there is no picker anywhere |
| `I18N.DEFAULT_LOCALE` | One of `I18N.LOCALES`: what a person sees when neither the account, the cookie nor the browser says one of them |

Every key has a default, so a small file is enough (like the backend's small config).

## 2. The backend decides what exists, the configuration decides what is shown

A feature is visible only when **the backend offers it and the configuration allows it**:

| Source | Gives |
|--------|-------|
| `GET /app/capabilities` (public, Tenshi 2.1) | Before sign-in: registration, email confirmation, password recovery, 2FA, OAuth providers, tenancy, session policy, news emails, languages |
| `GET /me/context` | After sign-in: modules that are on, permissions, `ui` keys, preferences |
| `tenshi-frontend-config.json` | What the project wants to show (`false` hides, `"auto"` follows the backend) |

A feature can never be forced on when the backend does not offer it: `doctor` warns when the configuration asks for
something the backend lacks.

## 3. Templates (presets)

The three directions designed in phase 0 become templates, so a creator picks a look in one step:

| Template | Look |
|----------|------|
| `neon` (default) | Dark first, sky-blue accent with a blue glow, Unbounded titles (the approved design) |
| `halo` | Light first, minimal, black primary buttons, sky-blue details |
| `ink` | Dark sidebar with light content, rounded cards, pink accent |

A template is a set of tokens (colors for both themes, radius, shadows, fonts). Overrides in `BRAND.COLORS` replace
single tokens. Hover and pressed shades are derived from the accent (`color-mix`), and `doctor` plus the contrast
test refuse a combination that fails WCAG AA.

**Text on a color is chosen automatically.** With `ON_ACCENT: "auto"`, the text and icons on the accent (and on every
colored surface: danger, success, badges) use black or white, whichever reaches the higher contrast ratio with that
color (WCAG relative luminance). A light yellow accent gets black text, a dark blue one gets white. The installer and
`config check` show the pick and its ratio; a creator who prefers another color writes it, and the check only warns
if it fails AA.

**A gallery so people can see before choosing.** The docs have a page per template with screenshots in light and dark,
on desktop and phone, and with each mobile navigation (`tabs` and `drawer`). The screenshots are taken by a script
(`npm run tf -- docs screenshots`, Playwright against the mock backend), so they always match the code; the CI fails
if they are older than the templates. Locally, `npm run tf -- preview --template=halo --mobile-navigation=drawer`
starts the app with that combination without touching the config file.

## 4. How it is applied (no screen is rewritten)

- **Tokens:** the root layout renders the CSS variables of the chosen template and overrides, with the CSP nonce.
  Components only use tokens (constitution VI), so the whole app follows.
- **Mobile navigation:** the shell renders the bottom tab bar or the left drawer from `LAYOUT.MOBILE_NAVIGATION`; the
  entries are the same `nav.ts` entries.
- **Breadcrumb, command palette and switchers:** each one renders only if its flag is on.
- **Features:** pages and menu entries of a feature check `FEATURES` plus the capabilities, on the server.

## 5. The installer: `npm run tf -- init`

Like `tenshi init` in the backend: questions first, then it writes the files. Every answer can also be given as a flag
or as an answers file, so it runs without questions in a CI.

1. Name of the project and the backend address (it calls `/app/capabilities` to show what the backend offers).
2. Template (`neon`, `halo`, `ink`) and, optionally, the accent color.
3. Mobile navigation (`tabs` or `drawer`), breadcrumb, command palette, theme and language switchers.
4. Features to hide even if the backend offers them.
5. Languages and the default one.

It writes `tenshi-frontend-config.json` and `.env.local` (it generates the session key and asks for the backend API key
without echoing it), and runs `doctor`.

## 6. What is configured where

The rule: **the backend decides what exists and the rules; the frontend decides how it looks and what it shows**.

| Setting | Backend (`tenshi-config.json`) | Frontend (`tenshi-frontend-config.json`) |
|---------|--------------------------------|-------------------------------------------|
| Look: template, colors, text on colors, radius, density, fonts, logo | — | ✔ |
| Theme: light, dark or system, and whether people can change it | — (it only stores each person's choice in `/me/preferences`) | ✔ `THEME` |
| Layout: mobile navigation (tabs or drawer), sidebar, breadcrumb, command palette, language switcher | — | ✔ `LAYOUT` |
| Modules: 2FA, social sign-in, billing, AI… | ✔ `MODULES` (on or off) | Can only hide (`FEATURES`, `"auto"` or `false`) |
| Registration, email confirmation, password recovery | ✔ `AUTH` | Can only hide |
| Password policy, session limit, lockouts | ✔ `AUTH.PASSWORD_POLICY`, `AUTH.SESSIONS` | Reads them (checklist, messages); never changes them |
| Roles and permissions | ✔ (database, roles screen) | Reads them (menus, guards) |
| Languages | ✔ the languages of its messages and emails | Which of those the interface offers (`I18N`), never one the backend lacks |
| Emails: provider, sender, news | ✔ `EMAIL` | Shows the news switch only if the backend has news emails |
| Name of the product | ✔ `COMPANY` (emails, OpenAPI) | ✔ `BRAND.NAME` (the app); the installer offers the backend's name as the default |
| Secrets (keys, passwords) | ✔ `.env` or the config of an environment | Only in the environment, never in the JSON |

When both sides touch the same thing (a feature, the languages, the name), the frontend never shows more than the
backend offers, and `config check` warns about a difference.

## 7. Name and documentation

- The product is **Tenshi Frontend**, the companion of **Tenshi Backend**: it adapts to that backend and uses only its
  contract. Repository `Tenshi-Frontend`, package `tenshi-frontend`, CLI `npm run tf`, variables `TENSHI_FRONTEND_*`.
  The rename happens before the first public commit, so nobody depends on the old names.
- Documentation in English and Spanish with the same shape as the backend:
  - `README.md` / `README.es.md`: what it is, the relation with Tenshi Backend, a quick start in three steps;
  - `docs/en|es`: getting started, configuration (this file explained for users), templates and theming,
    architecture, security, deployment, testing, the generator.

## 8. Languages (phase 2j)

**Five languages**, with the BCP 47 codes of the backend: `en` (default), `es`, `pt-BR`, `zh-CN`, `ja`. The address never
carries the language, except the public page: `/es` is the landing in Spanish, so a search engine finds it
([150](150-landing.md), section 4.1).

- **Which one a person gets**, the first that exists: the preference of the account (it comes with the session), the cookie
  `tenshi_locale` (one year, written on the first visit), `Accept-Language`, `I18N.DEFAULT_LOCALE`.
- **Tags** (`src/lib/i18n/languages.ts`, the only place with the rule): `pt`, `pt-PT` → `pt-BR`; `zh`, `zh-Hans`, `zh-SG` →
  `zh-CN`; `es-419` → `es`; `ja-JP` → `ja`. **Traditional Chinese is not supported and never falls to Simplified**: `zh-TW`,
  `zh-HK`, `zh-MO` and `zh-Hant` get the next language of the browser or the default. A bare `zh` that comes with one of them
  is not Simplified either.
- **The picker** (account menu or header, public pages, Preferences) names each language in its own language and offers `I18N.LOCALES` ∩
  `languages` of `GET /app/capabilities`; without an answer, `I18N.LOCALES`. With one language it does not exist.
  `LAYOUT.LANGUAGE_SWITCHER: false` leaves only the one of Preferences.
- **A change of language** applies at once without losing the page, is saved in the account, and shows no "saved" notice: the
  page in the new language is the notice.
- **What the web tells the backend**: the language of the page at sign-up (`language`), so the account and its emails are born
  in it; and `Accept-Language` in the calls where the backend writes for people (send an invitation, the descriptions of
  the permissions). Everywhere else the account decides.

**Texts.**

- `src/messages/<language>.json` and `src/features/<feature>/messages/<language>.json`, loaded one language at a time.
- The words come from the glossary (`docs/en|es/i18n-glossary.md`): one word for each thing, informal and respectful tone
  (`tú`, `você`, `你`, です・ます).
- `npm run messages` checks every language of `I18N.LOCALES`: same keys, same variables, same tags, no empty text,
  every file registered. The unit tests format every text in every language and check `src/app/global-error-texts.json`.
- The generator writes a new module in every active language. Its own sentences are translated; the words of the module (the
  labels of the contract) start in English and are listed as a warning until somebody translates them. A warning, not
  an error: a module can be tried before it is translated, and a phase cannot end with one.
- **Every phase, from this one on, writes its texts in the five languages in the same change.**
- Not translated: the names that each company types (plans, roles, coupons), the brand, the legal texts. `/terms` and
  `/privacy` look for `content/legal/<document>.<language>.md`, then the one of the default language, then the example
  template (English and Spanish only, marked as an example).
- The translations were made with AI: a native person reads them before a launch.

**Look.**

- Chinese and Japanese use the fonts of the device and never download one. Latin letters and digits keep Inter; the big titles
  use the same stack, because Unbounded has no such letters; the wordmark keeps its own.
- `line-break: strict`, `text-autospace: normal`, no letter spacing.
- A label never depends on its length in English: a button, a tab and a filter grow with their text, and a closed select
  shows one line. In Portuguese the closed picker of a phone says "Português"; its menu says "Português (Brasil)".
- Screens are looked at in the five languages, at 1366 and 390, in light and dark, before the owner sees them.
