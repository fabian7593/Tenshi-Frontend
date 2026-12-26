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
backend image is built from `../backend` (another folder: `TENSHI_BACKEND_CONTEXT`) or taken from `TENSHI_BACKEND_IMAGE`. It needs Docker Compose 2.24.4 or newer (`docker compose version`). Three things of the backend that Compose does not invent:

- **Its settings file.** The image of the backend brings none and does not start without one. Compose mounts
  `../backend/tenshi-config.prod.json`, or the file you name in `TENSHI_BACKEND_CONFIG`.
- **Its other secrets**, in `../backend/.env.production` (another file: `TENSHI_BACKEND_ENV_FILE`): the encryption keys of the
  second step and of the webhooks, and the keys of your payment provider, your email service and your AI. The backend does not
  start in production without the encryption keys of the modules you turned on. Never commit that file.
- **Its tables, the first time.** Run `docker compose run --rm backend npm run setup:prod -- --yes` once: it creates the tables
  and the first administrator, with the password you wrote in `TENSHI_SUPER_ADMIN_PASSWORD`.

## The padlock of your domain

In a server of your own (a VPS, for example), the same Compose puts your app at your address with the padlock of the browser
(https), and does the same for [the domain of every company](branding-and-agency.md#your-own-domain). You never ask for a
certificate, install one or renew one.

1. **Point your name to the server.** In the DNS of your domain, an `A` record: `app.example.com` with the IP of the server.
   Open the ports 80 and 443 in its firewall.
2. **Write two lines in `.env`:**

   ```bash
   APP_DOMAIN=app.example.com
   ACME_EMAIL=you@example.com
   ```

3. **Run `docker compose up -d --build`**, the same command as always. Open `https://app.example.com`: the first visit takes a
   few seconds, the next ones do not.

What those two lines do: they add `compose.https.yaml` (a line of `.env.example` that you do not touch takes care of it), which
puts [Caddy](https://caddyserver.com) in front of the web. Caddy is a free web server that gets the certificates from Let's
Encrypt and renews them. The web stops answering on the port 3001 by itself, the links of the emails use your address, and the
backend learns the IP of each visitor. Your payment provider, your email
service and the assistants of your customers also reach the backend at your address, only at these three places:
`/payments/webhooks/`, `/email/webhooks/` and `/mcp`. Nothing else of the backend is open. With the module `mcp`, write
`MCP.SERVER.PUBLIC_URL` as `https://app.example.com/mcp` in the settings of the backend.

### The domains of the companies

Nothing else to install. Turn them on in the settings file of the backend:

```json
"TENANCY": { "MODE": "multi", "ORG_BRANDING": "white_label", "CUSTOM_DOMAINS": true }
```

and add the feature `custom_domain` (next to `white_label`) to the plans that include it. The name the companies point their
CNAME to (`CUSTOM_DOMAIN_TARGET`) is already `APP_DOMAIN`.

How a padlock is born: somebody opens `https://app.example.com` for the first time; Caddy has nothing for that name and asks the web
`GET /api/tls/allowed?domain=app.example.com`; the web asks the backend, which says yes only to a domain that is checked and in
use. So **nobody can make your server ask for certificates of names that are not of a customer**, which is the usual way to use
up the limits of Let's Encrypt. The answer is the same for a name that does not exist and for one that is waiting, and the web
keeps it for a few seconds.

> The guide of the backend has a longer Caddyfile, with an internal address that carries the API key. It is for a front end that
> does not know how to answer that question. This web does, so you do not need it, and Caddy never sees a key.

### Which one do I choose?

|                | Caddy (the two lines above)                              | Vercel                                                             | Cloudflare for SaaS                                                            |
| -------------- | -------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| Choose it when | you have a server of your own. **The simplest to begin** | the web is already on Vercel                                       | you already use Cloudflare, or need its protection and speed in many countries |
| Your address   | `APP_DOMAIN`                                             | the domain of the project                                          | your zone in Cloudflare                                                        |
| Each company   | nothing to do                                            | your backend adds the domain to the project with the API of Vercel | your backend creates a "custom hostname" with the API of Cloudflare            |
| Cost           | free                                                     | in the plan, with a limit (see their page)                         | a number of them free, then a price for each one (see their page)              |
| In the web     | nothing                                                  | `TENSHI_FRONTEND_ORIGIN` with your address                         | the same, and the visit has to keep the name of the company in `Host`          |

With Vercel and Cloudflare, the backend tells your code when to call them with its events `organization.domain_verified` (add
it) and `organization.domain_failed` or `organization.updated` (take it off): see the guide of the backend, "Custom domain".
Set `TENANCY.CUSTOM_DOMAIN_TARGET` to the name they give you.

**Is it standard?** Yes. A certificate on demand with a question before it is how small and middle white-label products do it with
Caddy; the big ones use Cloudflare for SaaS or the hosting they are on.

### If something does not work

| What you see                                                 | What it is                                                                                                            |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `set ACME_EMAIL in .env` when it starts                      | one of the two lines is empty. Write both, or leave both empty to run without Caddy                                   |
| `unknown tag !reset` or similar                              | Docker Compose is older than 2.24.4: update it                                                                        |
| Your address does not open, or the browser warns             | the name does not point to the server yet, or the ports 80 and 443 are closed. `docker compose logs caddy` says which |
| The domain of a company says "This address is not ready yet" | the name arrives but the backend does not have it as checked: look at **Company > Brand** of that company             |
| The domain of a company does not connect at all              | the CNAME does not point here, or the domain is not checked yet                                                       |

Keep these volumes, and never delete them with `docker compose down -v`:

| Volume          | What it has                                                                |
| --------------- | -------------------------------------------------------------------------- |
| `db-data`       | The database: everything                                                   |
| `backend-files` | The files the people uploaded                                              |
| `caddy-data`    | The certificates. Without it every restart would ask for all of them again |

The first two go in your backups: [Backups](https://github.com/fabian7593/Tenshi-Backend/blob/main/docs/en/DEPLOYMENT.md#backups).

## Behind a reverse proxy

If you already have a proxy (Nginx, a load balancer), leave `APP_DOMAIN` empty and put the web behind it. The proxy ends https
and does two things:

- sends the name the visitor wrote, in `Host` or in `X-Forwarded-Host`. It is what tells the domain of a company from the main
  address. The proxy has to **write** `X-Forwarded-Host`, never pass on the one of the visitor;
- appends the visitor address to `X-Forwarded-For`, with `TENSHI_FRONTEND_TRUSTED_PROXY_HOPS` set to the number of proxies.

The backend can stay in a private network; the web needs only `TENSHI_API_URL`. **The notices of the payment providers**
(Stripe, PayPal...) go to the backend, not to the web: with the backend in a private network give it a name of its own in the
proxy, with only the addresses of the webhooks open ([Paying](checkout.md)).

With the domains of the companies on, a name that is neither `TENSHI_FRONTEND_ORIGIN` nor a checked domain gets the page "This
address is not ready yet". So open the app at the address you wrote in `TENSHI_FRONTEND_ORIGIN`, also in your tests
(`localhost` and an IP always count as the main address).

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

Each copy remembers for up to 30 seconds which company a domain belongs to. A domain that a company removes closes at once in the
copy that removed it, and in the others when those seconds pass.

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

Both are addresses of the main site. Somebody who pays from the domain of a company comes back to that domain: the web tells the
backend with `return_host`, and the backend accepts it only when it is the checked domain of the company that pays. There is
nothing to set.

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
- Set the key of the visitor IP in the web and the backend, or `SERVER.TRUST_PROXY` (see above). With `APP_DOMAIN` it is done
  for you.
- If your companies use their own domain, connect one of yours first (`app.` and a name you own) and follow the three steps as a
  customer would, with the padlock at the end.
