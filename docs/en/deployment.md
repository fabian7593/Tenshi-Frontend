# Deployment

## Build and run

```bash
npm ci
npm run build
npm run start            # node .next/standalone/server.js
```

Provide the environment variables of [configuration.md](configuration.md) in the environment of the process. In
production the start stops, naming the variables (never their values), if one is missing, short, a development value or
repeated. `tenshi-frontend-config.json` travels with the code; use `tenshi-frontend-config.<env>.json` plus
`TENSHI_FRONTEND_ENV` for a file per environment. The configuration is read at build time too: build with the same
file you will run.

## Docker

```bash
docker build -t tenshi-frontend .
docker run -p 3001:3001 --env-file .env tenshi-frontend      # no secret lives in the image
```

The image is multi-stage, uses the standalone output, runs as a non-root user and has a health check
(`/api/health`).

## Docker Compose

`cp .env.example .env`, fill the required values and run `docker compose up --build`: backend, MariaDB and web. The
backend image is built from `../tenshi` or `TENSHI_BACKEND_IMAGE`.

## Behind a reverse proxy

Put the web behind a proxy that terminates https, sets `X-Forwarded-Host` and appends the visitor address to
`X-Forwarded-For`. Set `TENSHI_FRONTEND_TRUSTED_PROXY_HOPS` to the number of proxies. The backend can stay in a private
network; the web needs only `TENSHI_API_URL`.

## Several instances

The renewal of the session is single flight inside one process. Across instances two may refresh the same refresh token
at nearly the same time, which the rotation of Tenshi 2.1 reads as a stolen token. Set
`JWT.REFRESH_TOKEN.REUSE_GRACE_SECONDS` in the backend: a refresh of the same token inside that window is answered again
instead of revoking the session. Nothing changes in the web.

## Before you ship

```bash
npm run tf -- doctor --production
npm run tf -- config check --backend
```

Also before you open to the public:

- Write your own terms and privacy policy in `content/legal/` (`terms.en.md`, `terms.es.md`, `privacy.en.md`,
  `privacy.es.md`), or point `LEGAL` to the pages of your site. Until then `/terms` and `/privacy` show an example text
  marked as an example. The Docker image copies the `content/` folder of the project; with a read-only image you can mount
  it instead (`content/legal` next to `server.js`).
- In the backend set `PAYMENTS.RETURN_URL` to `<web origin>/billing/return` and `PAYMENTS.CANCEL_URL` to
  `<web origin>/billing/plans?canceled=1` (see [Paying](checkout.md)).
