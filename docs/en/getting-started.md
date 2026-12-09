# Getting started

Tenshi Frontend is the web application of the Tenshi backend. It runs next to your backend and shows what the backend
offers.

## What you need

- Node.js 22.13 or newer.
- A running Tenshi backend, 2.1 or newer (it has `GET /app/capabilities` and `GET /me/context`).
- The API key the backend expects in `x-api-key` (its `SECRET_API_KEY`).

## Three steps

```bash
npm ci                 # 1. install
npm run tf -- init     # 2. answer the questions
npm run dev            # 3. open http://localhost:3001/sign-in
```

On PowerShell, quote the double dash: `npm run tf '--' init`.

### What `init` does

1. Asks the name of the project and the address of the backend, and calls `GET /app/capabilities` to show what the
   backend offers.
2. Asks the template (`neon`, `halo`, `ink`) and, if you want, an accent color.
3. Asks the mobile navigation (`tabs` or `drawer`), the breadcrumb, the command palette, and the theme and language
   switchers.
4. Asks which features to hide even if the backend offers them.
5. Writes `tenshi-frontend-config.json` (only what differs from the defaults) and `.env.local` (the address, the API
   key that you type without seeing it, a generated session key and the origin). It never overwrites names that
   `.env.local` already has.
6. Runs `config check` and compares the result with the backend.

Without questions (for a CI or a script):

```bash
echo "$TENSHI_API_KEY" | npm run tf -- init --yes --api-key-stdin \
  --backend=http://localhost:3000 --template=halo --mobile-navigation=drawer --hide=REGISTRATION
npm run tf -- init --yes --answers=answers.json   # the answers file never holds a secret
```

Every flag: `--name`, `--backend`, `--origin`, `--template`, `--accent`, `--mobile-navigation`, `--breadcrumb`,
`--command-palette`, `--theme-mode`, `--user-can-change-theme`, `--language-switcher`, `--hide` (comma list of
features), `--locales`, `--default-locale`, `--force` (overwrite an existing `tenshi-frontend-config.json`).

## Try a look before you choose

```bash
npm run tf -- preview --template=ink --mobile-navigation=drawer      # http://localhost:3401
```

It starts the app with that combination and leaves your configuration file untouched. The gallery in
[templates.md](templates.md) shows every combination.

## Tell the backend where the web is

The backend sends people back to the web in three places: after a payment, in the links of its emails and after a social
login. By default the web runs on port 3001 and the backend on 3000. Set this in the backend (in production use the
public address of the web instead of `http://localhost:3001`):

| Backend setting          | Value                                            |
| ------------------------ | ------------------------------------------------ |
| `COMPANY.FRONT_END_HOST` | `http://localhost:3001/`                         |
| `PAYMENTS.RETURN_URL`    | `http://localhost:3001/billing/return`           |
| `PAYMENTS.CANCEL_URL`    | `http://localhost:3001/billing/plans?canceled=1` |

`/billing/plans?canceled=1` is the right route for a customer who gives up at the provider: it shows the plans again
with a note that nothing was charged. Details, the visitor IP and several copies of the web: [deployment.md](deployment.md).

## Check your setup

```bash
npm run tf -- doctor               # the environment: names and verdicts, never values
npm run tf -- config check --backend   # the configuration, and what the backend does not offer
```

## Everything at once with Docker

`cp .env.example .env`, fill the required values and `docker compose up --build` starts the backend, MariaDB and the
web. See [deployment.md](deployment.md).

## The old name

The project was called Tenshi Web. The variables `TENSHI_WEB_*` are now `TENSHI_FRONTEND_*` (`doctor` tells you which
ones to rename) and `npm run tw` is a temporary alias of `npm run tf`.
