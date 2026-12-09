# Security

## 1. Threat model (what we defend against)

| Threat                                   | Defense                                                                                           |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Stolen token through JavaScript (XSS)    | Tokens only in an `httpOnly` cookie; strict CSP with nonce; no `dangerouslySetInnerHTML`          |
| Key of the backend leaked to the browser | BFF; nothing secret in `NEXT_PUBLIC_*`; CI scans the build for secret names and canary values     |
| Cross-site request forgery (CSRF)        | `SameSite=Lax` cookie; Server Actions check the origin; route handlers require POST + same origin |
| Session fixation or theft                | Sealed cookie bound to the backend session (`sid`); logout revokes it in the backend              |
| Clickjacking                             | `frame-ancestors 'none'` and `X-Frame-Options: DENY`                                              |
| Open redirect                            | Return paths come from an allow-list and are relative only                                        |
| Privilege escalation in the interface    | The web checks permissions on its server; the backend decides; no role id in code                 |
| Brute force                              | Backend limits per visitor (`SERVER.TRUST_PROXY` makes the visitor IP reach it)                   |
| Leaks through logs or errors             | Logger scrubs secrets and personal data; generic errors in production                             |
| Supply chain                             | Exact versions, `ignore-scripts`, `npm audit`, license check                                      |

## 2. Session

- **Cookie**: `__Host-tenshi_session` in production (`Secure`, `Path=/`, no `Domain`), `tenshi_session` on
  `http://localhost`. Always `httpOnly` and `SameSite=Lax`.
- **Content**: access token, refresh token, backend session id (`sid`), expiry, active organization, key id.
  **Never a password or a 2FA code.**
- **Sealing**: AES-256-GCM. Keys come from `TENSHI_FRONTEND_SESSION_KEYS`, each with an id, so keys rotate without
  signing everybody out. A separate key is derived per purpose with HKDF (session, return path, short-lived flows).
- **Lifetime**: the backend decides (refresh token). The web adds an absolute cap (default 30 days) and an idle cap.
- **Renewal**: `proxy.ts` renews the access token when it has less than 60 seconds left, with
  `POST /auth/refresh_token` (token in the body, **never in a URL**). Concurrent renewals of one session share one
  call. If the backend refuses, the session ends; if the backend is down, the session is kept and the page shows the
  error.
- **Sign out**: `POST /auth/logout` (the backend revokes the session), then the cookie is cleared. "Sign out
  everywhere" calls `POST /auth/logout_all`.
- **Organization switch** (multi-tenant): `POST /me/organization` returns new tokens; the cookie is replaced.

## 3. Requests from the browser to the web

- **Server Actions**: Next.js compares `Origin` with the host. The proxy in front must send `X-Forwarded-Host`.
- **Route handlers that change data**: only `POST`; `Origin` must equal `TENSHI_FRONTEND_ORIGIN`; `Sec-Fetch-Site` must be
  `same-origin` (a missing header is refused in production).
- **Every Server Action** reads the identity from the session, never from the request body, and validates its input
  with zod.
- **Visitor IP**: the web forwards one IP to the backend, taken from `X-Forwarded-For` counting
  `TENSHI_FRONTEND_TRUSTED_PROXY_HOPS` entries from the right (the ones the trusted proxies appended). The leftmost entries
  are written by the client and are never used, so nobody can dodge the rate limits by inventing an IP. With
  `TENSHI_FRONTEND_TRUSTED_PROXY_KEY` (the same secret as `TENSHI_TRUSTED_PROXY_KEY` of the backend, 2f) the web sends it as
  `x-client-ip` plus `x-proxy-key` (the backend trusts `x-client-ip` only when the key matches); without a key it sends
  `X-Forwarded-For`. Both headers are protected: a caller of the client cannot override them. The key is server-only, never
  logged, never in the browser, and in production must be 32+ characters and different from the API key.
- **Several instances of the web**: renewals are single-flight inside one process; across instances the backend's
  `JWT.REFRESH_TOKEN.REUSE_GRACE_SECONDS` (Tenshi 2.1) makes a near-simultaneous refresh of the same token idempotent
  instead of a theft signal. No shared store is needed (it is the standard of Auth0 and Okta). Proven by
  `e2e/real/web-copies.spec.ts`.

## 4. Headers

- CSP with a per-request nonce and `strict-dynamic`; `object-src 'none'`; `base-uri 'none'`;
  `frame-ancestors 'none'`; `form-action 'self'`; `connect-src 'self'`; images from `'self' data: blob:` (files of
  the backend are served through the web).
- **No inline styles (2f).** `style-src` has the nonce (no `unsafe-inline` in production): the CSS of the theme and the brand
  is a `<style nonce>`, and the libraries that insert a style at run time get the nonce (`__webpack_nonce__` set in
  `src/instrumentation-client.ts`, `nonce` of the select viewport). No `unsafe-eval` (zod `jitless`; modules that
  client code imports never pull `node:crypto` through the `@/lib/session` barrel). **Annotated exception:**
  `style-src-attr 'unsafe-inline'` stays, because Radix and a few widths and accents are `style="..."` attributes, which
  cannot run code (reason written above the directive in `src/lib/security/csp.ts`). `e2e/console.spec.ts` fails on any CSP
  violation or `console.error`, in light and dark.
- `Strict-Transport-Security` in production, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin`, a strict `Permissions-Policy`,
  `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, `poweredByHeader: false`.
- The builders of these headers are pure functions with exact tests.

## 5. CORS, and why mobile apps are not blocked

CORS is a rule of **web browsers**, not a firewall. A browser asks the server "may a page of origin X read your
answer?". It does not depend on the IP of the user, and **native apps (Android, iOS, desktop) do not apply it**: they
send no `Origin` header, and Tenshi lets requests without `Origin` through
(`tenshi/middlewares/CorsHandlerMiddleware.ts`). They are protected by the API key, the JWT and the rate limits, not
by CORS.

| Client                                                   | Sends `Origin`?                                                                     | What to configure in Tenshi                 |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------- |
| Tenshi Frontend (BFF)                                         | No: the call goes server to server                                                  | Nothing. `ALLOWED_ORIGINS` can stay empty   |
| Native Android or iOS app                                | No                                                                                  | Nothing for CORS. Its own API key (see 2.1) |
| Hybrid app in a WebView (Capacitor, Ionic)               | Yes, one fixed origin for every user (`capacitor://localhost`, `https://localhost`) | Add that one origin                         |
| Another web site that calls the backend from the browser | Yes                                                                                 | Add its exact origin                        |

So in production `SERVER.CORS.MODE = "enforce"` with only the origins that really call from a browser. Every user of
an app shares the same origin, so one entry covers all of them, whatever their IP.

## 6. Files, uploads and links

- Downloads go through a route handler that checks the session, streams with a size cap and sets
  `Content-Disposition`. Signed URLs of the backend are opened by the web server, not given to the browser, unless the
  backend marks them as public and short-lived.
- Uploads (resumable, tus) go through a streaming proxy of the web with the session; the browser never sees the key.
- Links in emails of the backend (confirm account, reset password, invitations) open pages of the web, which call the
  backend on the server.

## 7. Secrets in the repository and the build

- `.env.example` with names and harmless values; real values only in the environment.
- The CI builds with canary values and fails if any server-only name or value appears in `.next/static`, the HTML or
  the RSC payload; source maps are not published.
- `npm run tf -- doctor` prints names, never values.
