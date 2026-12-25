# Architecture

## 1. Stack

Versions are pinned exactly at the start of phase 1 to the latest stable release of each package, and recorded in
`package.json`. The table gives the line chosen today.

| Area            | Choice                                                                                          | Why                                                                                   |
| --------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Framework       | **Next.js 16.4.x** (App Router), `output: "standalone"`                                         | Server Components and Server Actions make the BFF natural; `proxy.ts` renews sessions |
| UI runtime      | React 19.2.x                                                                                    | The version Next.js 16 ships with                                                     |
| Language        | TypeScript, strict, same major as the backend when Next.js supports it                          | One language and one style across Tenshi                                              |
| Runtime         | Node.js 22.13 or newer (CI on 22, 24, 26)                                                       | Same as the backend                                                                   |
| Styles          | Tailwind CSS 4.x with CSS variables as tokens                                                   | Themes and brands change through tokens                                               |
| UI primitives   | shadcn/ui (Radix) **behind `src/components/ui`**                                                | Accessible and well known; copied into the repo, so it is replaceable                 |
| Icons           | lucide-react                                                                                    | Same set everywhere                                                                   |
| Tables          | Own `DataTable` in `components/ui` (no table library)                                           | The standard of 040 §7 with server state in the URL needs little code; one less dependency |
| Forms           | react-hook-form + zod 4 (`@hookform/resolvers`)                                                 | Instant feedback in the browser, the same schema on the server                        |
| i18n            | next-intl, without the locale in the URL                                                        | ICU messages, plurals, server and client                                              |
| Contract        | `openapi.json` of the backend → generated types and zod schemas (`npm run tf -- contract sync`) | Contract first                                                                        |
| Tests           | Vitest + Testing Library, Playwright (Chromium, Firefox, WebKit), axe-core                      | See [060-quality.md](060-quality.md)                                                  |
| Lint and format | ESLint (flat config, `eslint-config-next`, typescript-eslint, jsx-a11y) + Prettier              | Same linter as the backend; layer rules with `no-restricted-imports`                  |

**License.** Tenshi Frontend uses Apache-2.0, like the backend. Every dependency above is MIT, Apache-2.0 or ISC, which fit
it. The shadcn/ui code copied into `src/components/ui` keeps its MIT notice in `THIRD_PARTY_NOTICES.md`. A project
built on Tenshi Frontend may replace the UI library with any other (see the constitution, VI.2).

## 2. Folders

```
tenshi-web/
├─ src/
│  ├─ app/                       Routes only: about 30 lines each, no logic
│  │  ├─ (public)/               sign-in, register, forgot-password, reset-password/[token],
│  │  │                          confirm/[token], accept-invitation/[token], oauth/callback (the provider travels in the state)
│  │  ├─ (shell)/                layout: requireSession() + AppShell
│  │  │  ├─ app/                 Workspace: what every user works with (client area)
│  │  │  ├─ org/                 Organization area (multi-tenant: owner and admin of the organization)
│  │  │  ├─ platform/            Platform area (super admin and admin of the platform)
│  │  │  └─ account/             Profile, security (password, 2FA), sessions, preferences, privacy
│  │  ├─ api/                    Route handlers only when a page cannot do it: POST session/refresh,
│  │  │                          file downloads, server-sent events of AI runs, upload proxy
│  │  ├─ error.tsx, global-error.tsx, not-found.tsx
│  │  └─ layout.tsx              <html>, fonts, theme, locale, CSP nonce
│  ├─ proxy.ts                   CSP nonce and headers, session renewal, locale cookie
│  ├─ instrumentation.ts         Validates the configuration at start (fails fast in production)
│  ├─ features/<module>/         One folder per backend module (same name)
│  │  ├─ components/             Screens and pieces of this feature
│  │  ├─ actions/<verb>.ts       Server Actions: validate (zod), session, permission, DAL, revalidate
│  │  ├─ dal/<entity>.ts         `import "server-only"`; calls the Tenshi client; returns Result
│  │  ├─ schemas/                zod schemas (generated from the contract, extended by hand when needed)
│  │  ├─ errors.ts               Backend error → message key
│  │  ├─ nav.ts                  Menu entries: area, icon, route, permissions, module
│  │  ├─ messages/<language>.json   Texts of the feature, one file per language
│  │  ├─ *.generated.ts          Written by the generator; never edited by hand
│  │  └─ index.ts                The public surface of the feature
│  ├─ components/
│  │  ├─ ui/                     Design system primitives (the only folder that imports the UI library)
│  │  └─ shell/                  Sidebar, top bar, organization switcher, user menu, command palette
│  └─ lib/
│     ├─ tenshi/                 server-only client of Tenshi: deadline, request id, Result, error kinds
│     ├─ session/                Sealed cookie, renewal, requireSession(), can(), session context
│     ├─ security/               CSP, headers, origin checks, safe redirects
│     ├─ config/                 Environment schema (zod) and public settings
│     ├─ i18n/                   next-intl setup; merges the messages of the features
│     └─ log/                    Logger that hides tokens, passwords and personal data
├─ contract/                     openapi.json of the backend + generated types and schemas + VERSION
├─ tenshi-frontend-config.json   Public settings (same shape as the backend's tenshi-config.json), see 090
├─ scripts/                      CLI: generator, contract sync, map, checks
├─ e2e/                          Playwright: journeys, responsive widths, accessibility
├─ specs/  docs/  .claude/skills/  AGENTS.md  CLAUDE.md
└─ Dockerfile  compose.yaml  .env.example
```

**Layers** (enforced by lint): `app` → `features` → `components/ui` and `lib`. A feature may use another feature only
through its `index.ts` or, on the server, its `server.ts` (a public page uses the second: the browser downloads every
client component behind the door, used or not). Only `dal/` imports `lib/tenshi`. Only `components/ui` imports the UI library.

## 3. Data flow

**Reading.** Page (Server Component) → `requireSession()` → feature DAL → `lib/tenshi` → Tenshi. The session context
(`/me/permissions` today, `/me/context` in 2.1) is read once per request with React `cache()`.

**Changing.** Form (client, validated with zod) → Server Action → validate again with the same schema → session →
`can(permission)` → DAL → Tenshi → `revalidatePath` or `refresh()` → toast with the result.

**Live data.** AI run events and progress use a route handler that opens the stream to the backend with the
session and passes it to the browser as server-sent events. The browser never holds a token.

**Caching.** Data of a user is never cached between users: authenticated calls use `cache: "no-store"`. Only public
data (for example the public list of plans) may use the cache of Next.js.

## 4. Errors

The client returns `Result<T, ApiError>` instead of throwing. Error kinds: `http`, `timeout`, `network`,
`invalid_response`. Each feature maps backend answers to message keys in `errors.ts`.

| Backend answer        | What the web does                                                                        |
| --------------------- | ---------------------------------------------------------------------------------------- |
| 401                   | One renewal of the session; if it fails, sign out and go to sign-in with the return path |
| 401 "invalid api key" | A setup error: error page for the operator, never a sign-out                             |
| 402                   | Not enough credits: offer the packs (credits module)                                     |
| 403                   | "You don't have access" state; the menu should not have shown it                         |
| 404                   | Not-found state                                                                          |
| 409                   | Conflict message from the backend, mapped to a key                                       |
| 422 / 400             | Field errors on the form                                                                 |
| 429                   | "Too many requests", honoring `Retry-After`                                              |
| 5xx, timeout, network | Error state with "Try again"                                                             |

## 5. Configuration

**Secrets and server settings** come from the environment only, validated by zod at start
(`instrumentation.ts`). In production a missing or weak value stops the start (same idea as the startup guard of
the backend).

| Variable                  | Meaning                                                                                                        |
| ------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `TENSHI_API_URL`          | Address of the backend (private network in production)                                                         |
| `TENSHI_API_KEY`          | Key of the web for the backend (`x-api-key`)                                                                   |
| `TENSHI_FRONTEND_SESSION_KEYS` | Keys that seal the session cookie, with an id: `v2:<base64>,v1:<base64>`. The first seals; all open (rotation) |
| `TENSHI_FRONTEND_ORIGIN`       | Public origin of the web (`https://app.example.com`), used by the origin checks                                |
| `TENSHI_API_TIMEOUT_MS`   | Deadline of a backend call (default 10000)                                                                     |
| `TENSHI_FRONTEND_TRUSTED_PROXY_HOPS` | Reverse proxies in front of the web (default 1). The visitor IP is the entry of `X-Forwarded-For` that many places from the right; 0 forwards no IP. The leftmost entries are written by the client and never trusted |
| `TENSHI_FRONTEND_TRUSTED_PROXY_KEY` | Optional secret shared with the backend (`TENSHI_TRUSTED_PROXY_KEY`): the visitor IP then goes as `x-client-ip` + `x-proxy-key`; without it, as `X-Forwarded-For`. Server-only |
| `TENSHI_FRONTEND_LOG_LEVEL`    | `error`, `warn`, `info`, `debug`                                                                               |
| `TENSHI_FRONTEND_PLANS_REVALIDATE_SECONDS` | Optional. Seconds the public price list is kept (1 to 3600, default 30); changes made in the plan screens refresh it at once |
| `TENSHI_API_PAYMENT_TIMEOUT_MS` | Optional. Deadline of a call that pays (1000 to 180000, default 30000), longer than the 15 s the backend waits for a provider |
| `TENSHI_FRONTEND_PAYMENT_WAIT_SECONDS` | Optional. Seconds the return page of a payment keeps asking the backend (3 to 600, default 60) |

**Public settings** live in `tenshi-frontend-config.json` (committed, no secrets; see [090](090-configuration-and-templates.md)): name, brand tokens, default locale,
logo. `npm run tf -- doctor` checks the environment and prints names, never values.

Files: `.env.example` is committed; `.env.local` is ignored; no `.env.production` is committed.

## 6. Deployment

- `Dockerfile` (multi-stage, `standalone`, non-root user, health check) and `compose.yaml` that starts **Tenshi
  backend + MariaDB + Tenshi Frontend** with one command, for trying it locally.
- Behind a reverse proxy (examples for Nginx and Caddy): HTTPS, `X-Forwarded-Host`, and it strips the
  `x-middleware-subrequest` header.
- The backend can stay in a private network: only the web reaches it.
- The web is not hosted by the project: each user deploys it. The project hosts only its own website (phase 5). The public page of each SaaS is part of its app ([150](150-landing.md)).

## 7. Observability

Structured logs without tokens, passwords or personal data. A request id travels to the backend (`x-request-id`)
so a problem can be followed end to end. OpenTelemetry is optional; no paid service is required.
