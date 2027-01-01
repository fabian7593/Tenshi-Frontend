# Configuration

There are two places, and the rule is simple: **the file holds what is shown; the environment holds what is secret.**

| Where                                | What                                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------------------ |
| `tenshi-frontend-config.json`        | Brand, look, layout, features, languages. Part of it reaches the browser: no secrets |
| Environment (`.env.local`, the host) | Backend address, API key, session keys, origin, proxies, logs                        |

## `tenshi-frontend-config.json`

Every key has a default, so a small file is enough. The editor completes it from
`tenshi-frontend-config.schema.json` (generated from the same schema the app uses: `npm run tf -- config schema`).

Layers, from the weakest: the defaults, `tenshi-frontend-config.json`, `tenshi-frontend-config.<env>.json` (the
environment is `TENSHI_FRONTEND_ENV`), and variables `TENSHI_FRONTEND__SECTION__KEY=value` (two underscores between the
levels; `true`, `false` and JSON lists are understood). Example:
`TENSHI_FRONTEND__LAYOUT__MOBILE_NAVIGATION=drawer`.

A key or a value that looks like a secret (an API key, a token, a private key, a JWT) is refused; the message names
the path and never the value.

### `BRAND`

| Key                                                                    | Values                                                                    | Meaning                                                                                        |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `NAME`                                                                 | text, 1 to 60 characters (default `Tenshi`)                               | Name in the title, the logo and the sign-in page                                               |
| `LOGO`                                                                 | `"diamond"` or a path in `/public`                                        | The Tenshi mark, or your own (your name goes next to it)                                       |
| `TAGLINE`                                                              | a text up to 160 characters, or one per language (`{ "en": …, "es": … }`) | The sentence next to the sign-in. With another `NAME` and no sentence, nothing of Tenshi shows |
| `TEMPLATE`                                                             | `neon` (default), `halo`, `ink`, `custom`                                 | Set of tokens, see [templates.md](templates.md)                                                |
| `COLORS.DARK`, `.LIGHT`                                                | object                                                                    | Replaces single tokens of the template in that theme                                           |
| `COLORS.*.ACCENT`                                                      | hex color                                                                 | The brand color (buttons, links, focus); hover and pressed shades are derived from it          |
| `COLORS.*.ACCENT_2`                                                    | hex color                                                                 | The second accent                                                                              |
| `COLORS.*.ON_ACCENT`                                                   | `"auto"` (default) or a hex color                                         | Text on the accent: `auto` picks black or white by WCAG contrast; a color forces it            |
| `COLORS.*.BACKGROUND`, `SURFACE`, `TEXT`, `MUTED`, `BORDER`, `SIDEBAR` | hex color                                                                 | Page, cards, text, secondary text, lines, sidebar                                              |
| `RADIUS`                                                               | `none`, `sm`, `md`, `lg`, `full`                                          | Roundness of controls and cards; each template has its own default                             |
| `DENSITY`                                                              | `comfortable` (default), `compact`                                        | Size of the text and the spacing                                                               |
| `FONTS.SANS`                                                           | `inter`                                                                   | Font of the text                                                                               |
| `FONTS.DISPLAY`                                                        | `unbounded` (default), `inter`                                            | Font of the titles                                                                             |

**Your logo is in three places**, because the emails and the receipts are made by the backend:

| Where it shows               | Setting                                                             | File                                |
| ---------------------------- | ------------------------------------------------------------------- | ----------------------------------- |
| The app and the sign-in page | `BRAND.LOGO`                                                        | `tenshi-frontend-config.json`       |
| The emails                   | `EMAIL.BRAND.LOGO_URL` (your own HTML templates use `COMPANY.LOGO`) | `tenshi-config.json` of the backend |
| The receipts in PDF          | `PAYMENTS.RECEIPTS.SELLER.LOGO_PATH`                                | `tenshi-config.json` of the backend |

### `THEME`

| Key               | Values                              | Meaning                                                                                                                                         |
| ----------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `MODE`            | `system` (default), `light`, `dark` | `system` follows the device. It is the theme of who has not chosen one, and the one the menus mark for them                                     |
| `USER_CAN_CHANGE` | `true` (default), `false`           | `true` shows the theme switcher and saves each person's choice; `false` fixes `MODE` for everybody: no switcher and the saved choice is ignored |

### `LAYOUT`

| Key                       | Values                     | Meaning                                                                                                                       |
| ------------------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `MOBILE_NAVIGATION`       | `tabs` (default), `drawer` | Bottom tab bar, or a hamburger button that opens a menu on the left                                                           |
| `SIDEBAR.COLLAPSIBLE`     | `true` (default), `false`  | Shows the button that collapses the sidebar to icons                                                                          |
| `SIDEBAR.START_COLLAPSED` | `true`, `false` (default)  | How the sidebar starts for a person who has not chosen yet                                                                    |
| `BREADCRUMB`              | `true` (default), `false`  | The trail of the page                                                                                                         |
| `COMMAND_PALETTE`         | `true` (default), `false`  | The search button and `Ctrl+K`                                                                                                |
| `LANGUAGE_SWITCHER`       | `true` (default), `false`  | The language menu                                                                                                             |
| `TOPBAR.SEARCH`           | `true`, `false` (default)  | The search button in the top bar. `false`: it sits at the top of the menu (sidebar, drawer, "More"), and `Ctrl+K` still works |
| `TOPBAR.THEME`            | `true`, `false` (default)  | The theme menu in the top bar. `false`: it is in the account menu, and in Preferences                                         |
| `TOPBAR.LANGUAGE`         | `true`, `false` (default)  | The language menu in the top bar. `false`: it is in the account menu, and in Preferences                                      |

**The top bar.** By default it holds only the company, the credits, the notifications and the account, as Linear, Notion or
Vercel do. `COMMAND_PALETTE`, `THEME.USER_CAN_CHANGE` and `LANGUAGE_SWITCHER` turn a function off everywhere; `TOPBAR` only
says whether it sits in the bar. The credits are not a switch: they show whenever the SaaS uses credits (the `credits` module is
on) and the person may see the wallet, even at 0.

**Which one do I choose?** Put an extra in the bar when people use it every day: the search for a product with many records to
find (a CRM, a help desk), the language for a team that changes it often (support in several countries). Otherwise leave the
bar clean:

```json
"LAYOUT": { "TOPBAR": { "SEARCH": true } }
```

### `FEATURES`

`"auto"` (default) follows the backend; `false` hides the feature even if the backend offers it; `true` never forces
a feature the backend does not have (`config check` warns). The backend decides what exists
(`GET /app/capabilities` before sign-in, `GET /me/context` after), the file decides what is shown.

| Key                 | Where                                                                                                                                                                         |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `REGISTRATION`      | The "create account" link and `/register`                                                                                                                                     |
| `PASSWORD_RECOVERY` | The "forgot your password" link and its pages                                                                                                                                 |
| `TWO_FACTOR`        | The two-factor panel in Account, Security                                                                                                                                     |
| `SOCIAL_SIGN_IN`    | The social buttons on sign-in, register and the invitation page (the providers are the ones the backend lists; `TENSHI_FRONTEND_OAUTH_PROVIDERS` can only narrow them)        |
| `NEWS_PREFERENCES`  | The switch of the news emails in Account, Preferences, and the question and the box of [the newsletter](email-and-announcements.md#the-newsletter-news-only-for-who-says-yes) |
| `SESSIONS_PAGE`     | `true`/`false` only: Account, Sessions                                                                                                                                        |
| `PRIVACY_PAGE`      | `true`/`false` only: Account, Privacy                                                                                                                                         |

### `SAAS`

| Key     | Values                               | Meaning                                                                                                                                                                                                                             |
| ------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SHAPE` | `auto` (default), `personal`, `team` | The kind of SaaS the web follows when the backend does not say (`saas.shape` of `GET /app/capabilities` wins). `personal`: one account, no companies. `team`: companies. `auto`: `team` in multi-tenant mode, `personal` otherwise. |

The backend always decides what a person may do (creating a company, the limit of companies, seats); this key only fills the gap of an older backend. `config check` warns when it disagrees with the backend.

### `LEGAL`

| Key       | Values                                                                         | Meaning                                                                                                                                                                                                |
| --------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `TERMS`   | `{ "SOURCE": "file" }` (default) or `{ "SOURCE": "link", "URL": "https://…" }` | Where the terms of service (`/terms`) come from: `content/legal/terms.<language>.md` of the project (an example template, marked as such, while there is none) or a page of your own site (https only) |
| `PRIVACY` | The same                                                                       | The same for the privacy policy (`/privacy`)                                                                                                                                                           |

See [Paying](checkout.md#terms-and-privacy). The payment providers ask for the addresses of both pages.

### `PAYMENTS`

| Key                   | Values                      | Meaning                                                                                                                                         |
| --------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `COUPONS`             | `true` (default) or `false` | Shows the coupon field in the checkout and the coupons card in My payments. The backend still decides whether a coupon is valid                 |
| `MANUAL_REVIEW_HOURS` | `0` to `720` (default `48`) | The hours the screen promises for reviewing a transfer receipt. `0` promises no time. It is a promise of the project, not a rule of the backend |

See [Paying](checkout.md#coupons) and [bank transfer](checkout.md#paying-by-bank-transfer).

### `LANDING`

| Key                         | Values                                             | Meaning                                                                  |
| --------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------ |
| `ENABLED`                   | `true` or `false` (default)                        | `/` shows the public page to who has no session                          |
| `TYPE`                      | `self-service` (default), `demo`, `ai`, `waitlist` | Its kind                                                                 |
| `HERO`, `SECTIONS`, `IMAGE` |                                                    | How it opens, its sections in order, and the picture of the shared links |

The words are in `content/landing/<language>.json`. See [The landing page](landing.md).

### `I18N`

| Key              | Values                                                         | Meaning                                                                |
| ---------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `DEFAULT_LOCALE` | `en` (default), `es`, `pt-BR`, `zh-CN` or `ja`                 | Language when neither the account, the person nor the browser says one |
| `LOCALES`        | list of `en`, `es`, `pt-BR`, `zh-CN`, `ja` (default: the five) | Languages of the web; must include the default. With one, no picker    |

How each person gets theirs, how to leave only one and how to add another: [Languages](languages.md).

## Commands

| Command                                 | What it does                                                                                                                      |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `npm run tf -- config check`            | Validates the file, the secrets rule and the contrast of the template in both themes; shows the text color it picks on the accent |
| `npm run tf -- landing --type=<kind>`   | Turns the public page on, with the files of its words ([the landing page](landing.md)); `--off` turns it off                      |
| `npm run tf -- config check --backend`  | The same, plus a warning for what you ask and the backend does not offer                                                          |
| `npm run tf -- config schema [--check]` | Writes (or verifies) the JSON Schema                                                                                              |

## Environment variables

| Variable                                   | Meaning                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TENSHI_API_URL`                           | Address of the backend                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `TENSHI_API_KEY`                           | Key of the web for the backend (`x-api-key`). In production at least 32 random characters                                                                                                                                                                                                                                                                                                                                                                                        |
| `TENSHI_FRONTEND_SESSION_KEYS`             | `id:base64` keys (32 bytes each) that seal the session; the first seals, all open                                                                                                                                                                                                                                                                                                                                                                                                |
| `TENSHI_FRONTEND_ORIGIN`                   | Public origin of the web (https in production, no path)                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `TENSHI_API_TIMEOUT_MS`                    | Deadline of a backend call (default 10000)                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `TENSHI_API_PAYMENT_TIMEOUT_MS`            | Optional. Deadline of a call that pays (buy, change, renew, confirm a payment), between 1000 and 180000 (default 30000). Keep it longer than the wait of the backend for the payment provider (`PAYMENTS.TIMEOUT_MS`, 15 seconds): if the web gave up first it would say «we got no answer» while the backend is still charging. Without an answer the same attempt can be repeated with the same key and nothing is charged twice                                               |
| `TENSHI_FRONTEND_TRUSTED_PROXY_HOPS`       | Reverse proxies in front of the web (default 1); the visitor IP is the `X-Forwarded-For` entry that many places from the right                                                                                                                                                                                                                                                                                                                                                   |
| `TENSHI_FRONTEND_TRUSTED_PROXY_KEY`        | Optional secret shared with the backend (`TENSHI_TRUSTED_PROXY_KEY`, with `SERVER.TRUSTED_CLIENT_IP.ENABLED`). With it the web sends the visitor IP as `x-client-ip` plus `x-proxy-key`; without it, as `X-Forwarded-For`. In production at least 32 characters, never a development value, and different from the API key. See [Deployment](deployment.md)                                                                                                                      |
| `TENSHI_FRONTEND_OAUTH_PROVIDERS`          | Optional. Without it the web shows every provider in `oauth_providers` of `GET /app/capabilities`, also the ones your project registers (any name of 2 to 30 characters: `a-z`, `0-9`, `_`, `-`; a provider without its own text shows its name with a capital letter and a generic key icon). With it, a comma list that only narrows what the backend offers. Turn on the `oauth` module in the backend and set its `OAUTH.FRONTEND_REDIRECT_URL` to `<origin>/oauth/callback` |
| `TENSHI_FRONTEND_LOG_LEVEL`                | `error`, `warn`, `info` or `debug`                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `TENSHI_FRONTEND_PLANS_REVALIDATE_SECONDS` | Optional. How long the public price page (`/pricing`) keeps the list of plans before reading it again, between 1 and 3600 (default 30). A change made in the plan screens of the platform shows at once; this only matters for a change made elsewhere                                                                                                                                                                                                                           |
| `TENSHI_FRONTEND_PAYMENT_WAIT_SECONDS`     | Optional. How long the page where a payment provider sends the customer back (`/billing/return`) keeps asking the backend before it says «We keep confirming your payment», between 3 and 600 (default 60). It never shows a success until the backend says `succeeded`                                                                                                                                                                                                          |
| `TENSHI_FRONTEND_ENV`                      | Name of the environment file `tenshi-frontend-config.<env>.json`                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `TENSHI_FRONTEND__SECTION__KEY`            | Overrides one key of the configuration file                                                                                                                                                                                                                                                                                                                                                                                                                                      |

In production the start stops, naming the variables (never their values), when one is missing, short, a development
value or repeated.

### Only with Docker Compose

These are read by `docker compose`, not by the web. The first two are all you write to open your app at your address with its
padlock, and the domains of your companies with theirs: see [The padlock of your domain](deployment.md#the-padlock-of-your-domain).

| Variable                                 | Meaning                                                                                                           |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `APP_DOMAIN`                             | The name of your app without `https://` (`app.example.com`). Empty: Compose runs the web alone, on the port 3001  |
| `ACME_EMAIL`                             | Your email, for the authority that gives the certificates. Nobody sees it                                         |
| `COMPOSE_FILE`, `COMPOSE_PATH_SEPARATOR` | Already written in `.env.example`: they add `compose.https.yaml` when `APP_DOMAIN` has a value. Do not touch them |
| `TENSHI_BACKEND_CONTEXT`                 | Optional. The folder of the backend, for Docker Compose (default `../backend`)                                    |
| `TENSHI_BACKEND_CONFIG`                  | Optional. The settings file of the backend (default `../backend/tenshi-config.prod.json`)                         |

The own domains of the companies have no variable in the web: the switch is `TENANCY.CUSTOM_DOMAINS` in the backend, and the web
follows it.
