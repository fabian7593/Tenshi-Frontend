# Architecture

Tenshi Frontend is a Next.js (App Router) application that is a **backend-for-frontend** of the Tenshi backend. The
browser talks only to this server; this server talks to the backend. The full design is in
[`specs/010-architecture.md`](../../specs/010-architecture.md).

```
Browser  ──►  Next.js server (this project)  ──►  Tenshi backend
  cookies        Server Components, Server Actions      x-api-key + Bearer tokens
  (sealed)       the only place with secrets            (never seen by the browser)
```

## Pieces

| Piece                     | What it does                                                                                                |
| ------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `src/app`                 | Routes only, about 30 lines each. `(public)` before sign-in, `(shell)` after                                |
| `src/features/<module>`   | One folder per backend module: components, Server Actions, data access (`dal`), schemas, messages, `nav.ts` |
| `src/components/ui`       | The design system: the only place that imports the UI library                                               |
| `src/components/shell`    | Sidebar, top bar, phone bar, tab bar, drawer, command palette                                               |
| `src/lib/tenshi`          | The server-only client of the backend: deadline, request id, `Result`, error kinds                          |
| `src/lib/session`         | Sealed session cookie, renewal, the context of `GET /me/context`, the menu entries                          |
| `src/lib/capabilities`    | `GET /app/capabilities` against `FEATURES`: what is shown                                                   |
| `src/lib/frontend-config` | The schema of `tenshi-frontend-config.json`, layers, secrets rule                                           |
| `src/lib/design`          | Templates, derived shades, contrast checks, the CSS of a template                                           |
| `contract/`               | `openapi.json` of the backend, the generated types and its `VERSION`                                        |
| `scripts/`                | The `tf` command line: init, config, preview, docs, doctor, contract, check                                 |
| `e2e/`                    | Playwright tests and the mock backend                                                                       |

## How the configuration reaches the screens

1. `next.config.ts` reads `tenshi-frontend-config.json` and its layers at build and at start, validates them (an invalid
   file stops the process with the paths of the problems) and hands the result to the app.
2. `tenshi-web.config.ts` exposes it to the code (`frontendConfig`, `publicConfig`).
3. The root layout renders the CSS variables of the chosen template with the nonce of the CSP, and sets the theme.
4. The shell reads `LAYOUT` and `THEME`; pages and menus read the features, which join `FEATURES` with the
   capabilities of the backend on the server.

## Links do not preload

Every link of the app is `Link` of `src/components/ui/link.tsx`; ESLint refuses `next/link` anywhere else. The one of Next
asks the server for every page that has a link on the screen, in case somebody opens it. That is free on a site of fixed
pages, but here each page is written for the person who asks: one screen cost about 80 calls to the backend (the menu, the
tabs and one for each conversation of the list), so opening four screens in a minute used up the limit of the backend
(`SERVER.RATE_LIMIT`) and the next one said "We could not load this page". Now only what is clicked is asked.

> **When do I turn it back on?** With `<Link prefetch href="…">`, for one link that nearly everybody follows (the next step
> of a form, for example). Not in a menu nor in a list.

## Rules that keep it simple

- Layers: route → feature → `dal` → client. ESLint enforces the imports.
- Components use tokens, never a raw color.
- A page never calls the backend from the browser; Server Actions and Server Components do.
- Texts live in `messages/<language>.json` (en, es, pt-BR, zh-CN, ja); `npm run messages` fails when a language lacks one.
  The language is never in the address: it comes from the account, the cookie or the browser. See [Languages](languages.md).
- **Errors are codes, the words are ours.** The backend's `info` is English text for developers: the web reads
  `data.reason` and `data.errors[{ field, code, params? }]` and shows its own text from its messages, under
  the field when there is one. It never shows `info` nor the name of a field or a column. An unknown code gets the
  generic error with a way to try again. See [SaaS shapes, companies and roles](saas-and-roles.md#errors-a-person-reads).
  _Known gap, closed in phase 2a:_ a few phase 1 screens still read `info` (the account forms, the 2FA step, sign-up
  and recovery); they move to the codes.
