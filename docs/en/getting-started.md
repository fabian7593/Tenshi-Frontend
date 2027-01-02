# Getting started

Tenshi Frontend is the web application of the Tenshi backend. It runs next to your backend and shows what the backend
offers.

## What you need

- Node.js 22.13 or newer.
- A running Tenshi backend, 2.5 or newer (`contract/VERSION` says the one this web was made with).
- The API key of the backend: `TENSHI_SECRET_API_KEY`, in its `.env`. The installer of the backend made it.

## With Claude Code: one sentence

You have nothing yet? The plugin of Tenshi downloads the backend and this web, installs them and leaves both running. In
Claude Code:

```
/plugin marketplace add fabian7593/Tenshi-Backend
/plugin install tenshi@tenshi
```

Then say what you want: "I want a SaaS for hair salons". For the screens of your own tables install the second plugin too,
`/plugin install tenshi-frontend@tenshi` ([generator.md](generator.md#skills-for-ai-agents)).

## Four steps

The web is another project. Put it **next to** the folder of your backend:

```bash
git clone https://github.com/fabian7593/Tenshi-Frontend.git web     # 1. download it, next to `backend`
cd web
npm ci                                                              # 2. install
npx tsx scripts/tf.ts init --backend-env=../backend/.env            # 3. answer the questions; it takes the API key from that file
npm run dev                                                         # 4. open http://localhost:3001/sign-in
```

Sign in with the email and the password of the administrator you gave to the installer of the backend.

`npx tsx scripts/tf.ts` is the same as `npm run tf --`. On Windows PowerShell, the second one needs the double dash between quotes: `npm run tf '--' init`.

### What `init` does

1. Asks the name of the project, one sentence about it (it shows next to the sign-in) and the address of the backend, and calls `GET /app/capabilities` to show what the
   backend offers.
2. Asks the template (`neon`, `halo`, `ink`) and, if you want, an accent color.
3. Asks the mobile navigation (`tabs` or `drawer`), the breadcrumb, the command palette, and the theme and language
   switchers.
4. Asks which features to hide even if the backend offers them, and if you want a public page, a [landing](landing.md)
   (an internal system does not need one).
5. Writes `tenshi-frontend-config.json` (only what differs from the defaults) and `.env.local` (the address, the API
   key that you type without seeing it, a generated session key and the origin). It never overwrites names that
   `.env.local` already has.
6. Runs `config check` and compares the result with the backend.

Without questions (for a CI or a script):

```bash
echo "$TENSHI_API_KEY" | npm run tf -- init --yes --api-key-stdin \
  --backend=http://localhost:3000 --template=halo --mobile-navigation=drawer --hide=REGISTRATION
npm run tf -- init --yes --backend-env=../backend/.env     # takes only the API key from that file, and never shows it
npm run tf -- init --yes --answers=answers.json   # the answers file never holds a secret
```

Every flag: `--name`, `--tagline`, `--backend`, `--backend-env`, `--origin`, `--template`, `--accent`, `--mobile-navigation`, `--breadcrumb`,
`--command-palette`, `--theme-mode`, `--user-can-change-theme`, `--language-switcher`, `--hide` (comma list of
features), `--landing` (`none`, `self-service`, `demo`, `ai` or `waitlist`), `--locales`, `--default-locale`, `--force` (overwrite an existing `tenshi-frontend-config.json`; the sample one of a
fresh clone needs no `--force`).

Another port: `--origin=http://localhost:3101`. `npm run dev` starts there from then on.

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
