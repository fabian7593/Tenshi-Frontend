# Tenshi Web

The web application of [Tenshi](https://github.com/fabian7593/Tenshi-Backend): a Next.js front end that talks to
the backend only from its own server (backend-for-frontend), with sealed `httpOnly` session cookies, a strict
Content-Security-Policy and no secret in the browser.

> **Status: phase 1b (account and platform base).** Sign-in with 2FA, registration, password recovery, the account
> pages (profile, security, sessions, preferences, privacy), users, roles and permissions, the audit log, and the
> shared table (`DataTable`). The specifications in [`specs/`](specs/README.md) are the source of truth.

## Requirements

Node.js 22.13 or newer (CI runs 22, 24 and 26) and a running Tenshi backend (2.1 for refresh-token rotation and
`GET /me/context`).

## Run it on your machine, next to a local backend

1. Start the Tenshi backend (it listens on port 3000 by default) with its database.
2. In this folder:

   ```bash
   npm ci
   cp .env.example .env.local      # then edit the values (see below)
   npm run tw -- doctor            # names only, never values
   npm run dev                     # http://localhost:3001 (PORT=3301 npm run dev to change it)
   ```

3. `.env.local` needs these variables:

   | Variable                  | What to put                                                                |
   | ------------------------- | -------------------------------------------------------------------------- |
   | `TENSHI_API_URL`          | Address of the backend, for example `http://localhost:3000`                |
   | `TENSHI_API_KEY`          | The same API key the backend expects in `x-api-key` (its `SECRET_API_KEY`) |
   | `TENSHI_WEB_SESSION_KEYS` | `id:base64` with 32 random bytes (the command is in `.env.example`)        |
   | `TENSHI_WEB_ORIGIN`       | `http://localhost:3001` (the address of this web)                          |

   The other variables have defaults. In development a missing value is allowed to be a development value; in
   production the start stops with the names of the problems.

4. Open `http://localhost:3001/sign-in` and sign in with a user of your backend.

On PowerShell, quote the double dash: `npm run tw '--' doctor`.

Everything at once (backend, MariaDB and web): `cp .env.example .env`, fill the required values, then
`docker compose up --build` (the backend image is built from `../tenshi` or `TENSHI_BACKEND_IMAGE`).

## Configuration

| Variable                        | Meaning                                                                                                                                                                                                                                      |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TENSHI_API_URL`                | Address of the backend                                                                                                                                                                                                                       |
| `TENSHI_API_KEY`                | Key of the web for the backend (`x-api-key`)                                                                                                                                                                                                 |
| `TENSHI_WEB_SESSION_KEYS`       | `id:base64` keys (32 bytes each) that seal the session; the first seals, all open                                                                                                                                                            |
| `TENSHI_WEB_ORIGIN`             | Public origin of the web (https in production)                                                                                                                                                                                               |
| `TENSHI_API_TIMEOUT_MS`         | Deadline of a backend call (default 10000)                                                                                                                                                                                                   |
| `TENSHI_WEB_TRUSTED_PROXY_HOPS` | Reverse proxies in front of the web (default 1). The visitor IP is the `X-Forwarded-For` entry that many places from the right; 0 forwards no IP. Never the leftmost one                                                                     |
| `TENSHI_WEB_LOG_LEVEL`          | `error`, `warn`, `info` or `debug`                                                                                                                                                                                                           |
| `TENSHI_WEB_OAUTH_PROVIDERS`    | Social sign-in buttons on the sign-in page: comma list of `google`, `github`, `linkedin` (default none). Turn on the `oauth` module and the providers in the backend, and set its `OAUTH.FRONTEND_REDIRECT_URL` to `<origin>/oauth/callback` |

In production the start stops, naming the variables (never their values), when one is missing, short, a
development value or repeated.

## Deployment

Put the web behind a reverse proxy that terminates HTTPS, sets `X-Forwarded-Host` and appends the visitor address to
`X-Forwarded-For` (set `TENSHI_WEB_TRUSTED_PROXY_HOPS` to the number of proxies). The backend can stay in a private
network.

**Several instances of the web.** The renewal of the session is single-flight inside one process. Across instances
two of them may refresh the same refresh token at nearly the same time; with the rotation of Tenshi 2.1 that looks
like a stolen token. Set `JWT.REFRESH_TOKEN.REUSE_GRACE_SECONDS` in the backend (Tenshi 2.1): a refresh of the same
token inside that window is answered again instead of revoking the session. Nothing changes in the web.

## Commands

| Command                                        | What it does                                                                      |
| ---------------------------------------------- | --------------------------------------------------------------------------------- |
| `npm run dev` / `build` / `start`              | Develop (port of `PORT`, 3001 by default), build, run the standalone build        |
| `npm run typecheck` / `lint` / `format:check`  | TypeScript (strict), ESLint (with the layer rules), Prettier                      |
| `npm test` / `npm run test:coverage`           | Vitest (units, components, actions)                                               |
| `npm run e2e`                                  | Builds and runs Playwright in Chromium, Firefox and WebKit against a mock backend |
| `npm run messages`                             | Fails when a message is missing in a language                                     |
| `npm run licenses`                             | Checks the license of every dependency                                            |
| `npm run secret-scan`                          | Builds with canary values and searches the output                                 |
| `npm run tw -- doctor`                         | Checks the environment                                                            |
| `npm run tw -- contract sync --from=<backend>` | Copies `openapi.json` and generates the types                                     |
| `npm run tw -- check`                          | Everything the CI runs                                                            |

The end-to-end tests use browsers that are already installed: set `PLAYWRIGHT_BROWSERS_PATH` to their folder (the CI
installs them on its runner with `npx playwright install`). The mock backend lives in `e2e/mock-backend`; it uses
invented users and test-only values.

## Security

See [`specs/020-security.md`](specs/020-security.md). To report a vulnerability, contact the maintainers privately
(see the security policy of the Tenshi backend); do not open a public issue.

## Contributing

Spec first, then code. Sign off every commit (`git commit -s`, DCO). License: Apache-2.0
([`LICENSE`](LICENSE), [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)).
