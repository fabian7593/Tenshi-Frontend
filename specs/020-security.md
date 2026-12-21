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
- **Route handlers that change data**: only `POST` (the one exception: `PATCH /uploads/files/<id>`, a part of an upload
  of the tray, spec 130 d5, with the same checks); `Origin` must equal the origin of the site the request came to
  (`TENSHI_FRONTEND_ORIGIN`, or the domain of a company: section 8); `Sec-Fetch-Site` must be `same-origin` (a missing header is
  refused in production).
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
- **The nonce of the document (2h).** The document keeps the policy it was loaded with, so a `<style>` that arrives in a client
  navigation must carry that nonce and not the one of the new request. The brand CSS goes through one client component
  (`BrandStyle`): the nonce of the request on the server, `pageNonce()` in the browser. The policy is not opened for it and the
  page is not reloaded. `e2e/brand-color.spec.ts` and `e2e/custom-domain.spec.ts` sign in, sign out and switch company without
  a reload, and check the color and that the policy refused nothing.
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

## 8. The own domain of a company (phase 2h)

With `TENANCY.CUSTOM_DOMAINS` a company opens the whole app at its own name (`app.acme.com`). One web then answers at many
addresses, and every rule of this spec that says "the origin" depends on one question: **whose address is this?** One function
answers it (`resolveSite`, `src/lib/site/resolve.ts`), for the proxy, the pages, the Server Actions and the route handlers. No
other code reads `Host`.

### 8.1 The site of a request

| Site          | When                                                                                                            | What opens                                                             |
| ------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `main`        | the host of `TENSHI_FRONTEND_ORIGIN`, `localhost`, an IP or a name without a dot; any name with the switch off   | the app, as always                                                     |
| `company`     | `GET /public/branding/by-domain?host=` says which company, with its `organization_id`                            | that company and the client spaces of the agency, nothing of the SaaS  |
| `unknown`     | the backend answers 404, or the name is not a name                                                              | a neutral 404 page that names nobody                                   |
| `unavailable` | the backend did not answer and nothing was remembered                                                           | a page that says «try again», with 503. Nobody guesses                 |

- **The name** comes from `Host`. `X-Forwarded-Host` counts only with the rule of the visitor IP: the entry
  `TENSHI_FRONTEND_TRUSTED_PROXY_HOPS` places from the right, and `Host` when there are fewer entries. Lower case, no port, no
  final dot, only the characters of a DNS name; anything else is never sent to the backend.
- **Fail closed.** A brand without `organization_id`, an answer of another shape or an error is never a company.
- The main address never waits for the backend. A company does not depend on the main address either.
- The proxy seals the accepted name in `x-tenshi-site` (AES-GCM, keys of the session, 60 seconds), because Next.js calls itself at
  `localhost` when a Server Action redirects and `Host` is lost on the way. A copy that comes from outside is deleted.

### 8.2 What cannot cross from one address to another

| Attack                                                                    | Why it fails                                                                                                                                                                        |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A page at the domain of Acme sends a form to the main address or to Initech | Server Actions and route handlers accept only the origin of the site the request came to. `unknown` and `unavailable` accept none                                                    |
| The session of one address is used at another one                         | The cookie has no `Domain` (`__Host-` with https), so the browser never sends it elsewhere                                                                                          |
| Somebody copies the cookie by hand to another address                     | Every page and action compares the company of the session with the ones that open at the site (`GET /me/organizations/by-domain`). Another company: `/site-access`, never the page   |
| Somebody of another company signs in there                                | The list is empty: the session is closed in the backend and the sign-in says why. An error of that read is also a no                                                                |
| A member of two companies switches to the other one there                 | `enterCompany` refuses on the server every company that does not open at the site                                                                                                    |
| A redirect takes the person to another host                               | Every redirect is a path, or is built with the origin of the site. No header of the request is ever part of one                                                                     |
| A thousand made-up names turn into a thousand questions to the backend    | Answers are remembered (30 s a company, 5 s a "nobody"), one question at a time per name, 1000 entries where the "nobody" ones leave first, and, for names never seen, 20 questions each 5 s for one IP address and 500 for all of them together: who tries them does not shut the door to a company that just arrived |
| Somebody makes the server ask for certificates of any name                | `GET /api/tls/allowed?domain=` is 200 only for a checked domain in use; 404 for the rest, and 503 (also a no) when the backend does not answer                                       |
| A payment sends the customer to a made-up address                         | `return_host` is the name of the site, written by the server, and the backend accepts it only when it is the checked domain of the company that pays                                |
| Somebody finds out which companies are customers                          | An address that is not connected, one that waits for its records and one that never existed answer the same page and the same 404                                                    |

The page of `unavailable` is a route handler (`site-status/unavailable/route.ts`), because a page of Next.js cannot answer 503. It is
written by hand with the nonce of the request, in the language of the visitor, and it names nobody.

### 8.3 What does not exist there

`/platform`, `/pricing`, `/terms`, `/privacy`, `/o/*` and `/oauth/*` answer 404 (the proxy, and their layouts again as a second
layer). Nobody creates a company nor an account without an invitation, and the sign-in with a provider is not offered: providers
only know the main address. `Strict-Transport-Security` goes **without `includeSubDomains`**: the names under the domain of a
company are not ours.

### 8.4 What the browser may know

The brand is public; the `organization_id` is not: it stays on the server until the person signs in. The people of a client space
see the brand of the agency and nothing else says that there is one, neither the page nor the network.

### 8.5 Tests

`src/lib/site/*.test.ts` (names, hops, cache and its budget), `src/features/site/site.test.ts`, `src/lib/proxy/handler.test.ts`,
`src/features/auth/{company-domain,site-landing}.test.ts`, and `e2e/custom-domain.spec.ts`, which opens the real names in the
browser (`--host-resolver-rules`) and replays actions and files with the origin of another address.

## 9. One document, one holder (phase 2l)

The session is one cookie for every tab, and a tab may keep showing Acme after another one went to Globex. The proxy refuses every
request whose page was drawn for another account, another company or another support visit, **before any code of the app runs**:
no action and no route handler has to remember it. A write without the mark is refused too (fail closed). The design, the
alternatives and the tests are in [spec 110, section 20](110-saas-shapes-and-roles.md#20-one-tab-one-company-and-exact-money-phase-2l).
The origin check (section 3) stays: it answers "which site sent this?", and this one "what was the person looking at?".
