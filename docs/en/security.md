# Security

The rules are in [`specs/020-security.md`](../../specs/020-security.md); this page is the short version.

- **No secret in the browser.** The API key and the session keys live in the environment of the server. `npm run
secret-scan` builds with canary values and searches the output for them.
- **Sealed sessions.** The tokens of the backend travel in a cookie that is sealed (AES-GCM with keys derived from
  `TENSHI_FRONTEND_SESSION_KEYS`), `httpOnly`, `SameSite`, and with the `__Host-` prefix on https. The first key seals,
  all keys open, so you can rotate them.
- **Renewal.** `proxy.ts` renews the session before it expires; the renewal is single flight inside one process. With
  several instances set `JWT.REFRESH_TOKEN.REUSE_GRACE_SECONDS` in the backend.
- **Strict CSP.** A new nonce per request; no `unsafe-inline` for scripts or styles in production. The CSS of a template
  is injected with that nonce.
- **Origin checks** on every mutation, safe redirects (`returnTo`), and rate limits of the backend that see the real IP
  of the visitor (`TENSHI_FRONTEND_TRUSTED_PROXY_HOPS`).
- **The configuration file has no secrets.** Part of it reaches the browser, so a key or a value that looks like a
  secret is refused, and the messages never print values.
- **Logs** hide tokens, passwords and personal data.
- **Dependencies**: `npm audit`, a license check of every package (permissive licenses only) and a CI that uses none of
  your secrets.
- **No internal text reaches a person.** Errors are shown from their stable codes with the web's own words; the
  backend's `info`, field and column names, engine codes and stacks never appear on a screen
  ([Architecture](architecture.md)).
- **Features are server decisions.** A hidden feature is also refused by its page (404), and the backend still judges
  every request.

To report a vulnerability, contact the maintainers privately (see the security policy of the Tenshi backend); do not
open a public issue.
