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

## The IP of the visitor

The backend limits requests, writes the audit trail and lists your sessions by IP. Its caller is the web, so without help
it would see the address of the web for everyone. The web finds the visitor in `X-Forwarded-For` (the entry
`TENSHI_FRONTEND_TRUSTED_PROXY_HOPS` places from the right: the entries on the left are written by the client and are
never trusted) and tells the backend in one of two ways:

| Way                             | What the web sends                 | What you set                                                                                                                                                                                                 |
| ------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| With a shared key (recommended) | `x-client-ip` and `x-proxy-key`    | The same random value (32 characters or more) in the web as `TENSHI_FRONTEND_TRUSTED_PROXY_KEY` and in the backend as `TENSHI_TRUSTED_PROXY_KEY`, and `SERVER.TRUSTED_CLIENT_IP.ENABLED=true` in the backend |
| Without a key (the default)     | `X-Forwarded-For` with the visitor | `SERVER.TRUST_PROXY` in the backend, as for any proxy                                                                                                                                                        |

The key stays on the server: it never reaches the browser, the logs or the configuration file, and the web removes any
`x-client-ip` or `x-proxy-key` that a visitor tries to send. The backend believes `x-client-ip` only when the key
matches, so a call that does not come through the web cannot make up an IP.

> **Which one do I choose?**
>
> - **The backend is private** (only the web can reach it, the usual and recommended setup): either works. Use the key if
>   you want the backend to ignore every other source of IPs; use `TRUST_PROXY` if you prefer to configure nothing more.
> - **The backend is also public** (a mobile app or a partner calls it directly): use the key. With `TRUST_PROXY` anyone
>   who reaches the backend could write `X-Forwarded-For` and pick the IP the backend records and rate limits; with the
>   key only the web can say who the visitor is, and the rest are seen with their real address.
>
> A shared secret between a proxy and an upstream, checked on every call, is the usual way to trust a forwarded address.

## Several copies of the web

You can run as many copies of the web as you need behind a load balancer: nothing is kept in the memory of a copy that
another one needs. The session lives in a sealed cookie, so any copy opens it, and every copy has the same
`TENSHI_FRONTEND_SESSION_KEYS`.

The only moment two copies can touch the same thing is the renewal of an expired session: both may use the same refresh
token at nearly the same time. Inside a copy that is one call (single flight). Between copies the backend answers: a
refresh token used again inside `JWT.REFRESH_TOKEN.REUSE_GRACE_SECONDS` (10 seconds by default, 60 at most) gets the same
successor instead of being read as a stolen token. That is the standard solution (Auth0 calls it the reuse interval and
Okta the grace period for refresh token rotation). **You do not need Redis or any other shared store**, and nothing
changes in the web. The real suite proves it: two copies, on ports 3102 and 3103, renew the same expired session at
once and both stay signed in (`e2e/real/web-copies.spec.ts`).

## The defaults of the web and the backend

Out of the box the web listens on port 3001 and the backend on 3000. In the settings of the backend set:

| Backend setting               | Value (development)                              | Why                                                                  |
| ----------------------------- | ------------------------------------------------ | -------------------------------------------------------------------- |
| `COMPANY.FRONT_END_HOST`      | `http://localhost:3001/`                         | Links of emails (confirm, reset, invitation) and the return of OAuth |
| `PAYMENTS.RETURN_URL`         | `http://localhost:3001/billing/return`           | Where a provider sends the customer after paying                     |
| `PAYMENTS.CANCEL_URL`         | `http://localhost:3001/billing/plans?canceled=1` | Where it sends the customer who gives up (see below)                 |
| `OAUTH.FRONTEND_REDIRECT_URL` | `http://localhost:3001/oauth/callback`           | Only when you use login with Google, GitHub and others               |

In production replace `http://localhost:3001` with the public origin of the web (the same as
`TENSHI_FRONTEND_ORIGIN`). **The right cancel route is `/billing/plans?canceled=1`**: it brings the customer back to the
choice of plans with a short note that nothing was charged. `/billing/return` is only for a payment that was tried, and
reads its result from the backend.

## Before you ship

```bash
npm run tf -- doctor --production
npm run tf -- config check --backend
```

Also before you open to the public:

- Write your own terms and privacy policy in `content/legal/` (`terms.en.md`, `privacy.en.md` and one more of each per
  language: `terms.pt-BR.md`), or point `LEGAL` to the pages of your site. Until then `/terms` and `/privacy` show an example text
  marked as an example. The Docker image copies the `content/` folder of the project; with a read-only image you can mount
  it instead (`content/legal` next to `server.js`).
- In the backend set `PAYMENTS.RETURN_URL` to `<web origin>/billing/return` and `PAYMENTS.CANCEL_URL` to
  `<web origin>/billing/plans?canceled=1` (see [Paying](checkout.md)).
- Set the key of the visitor IP in the web and the backend, or `SERVER.TRUST_PROXY` (see above).
