# Security

The rules are in [`specs/020-security.md`](../../specs/020-security.md); this page is the short version.

- **No secret in the browser.** The API key and the session keys live in the environment of the server. `npm run
secret-scan` builds with canary values and searches the output for them.
- **Sealed sessions.** The tokens of the backend travel in a cookie that is sealed (AES-GCM with keys derived from
  `TENSHI_FRONTEND_SESSION_KEYS`), `httpOnly`, `SameSite`, and with the `__Host-` prefix on https. The first key seals,
  all keys open, so you can rotate them.
- **Renewal.** `proxy.ts` renews the session before it expires; the renewal is single flight inside one process. With
  several instances set `JWT.REFRESH_TOKEN.REUSE_GRACE_SECONDS` in the backend.
- **Strict CSP.** A new nonce per request; no `unsafe-inline` for scripts or for style elements. See [Styles and the
  CSP](#styles-and-the-csp).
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

## Styles and the CSP

The policy has a nonce on `script-src` (with `strict-dynamic`) and on `style-src`: a `<style>` or a
`<script>` runs only if the server put the nonce of that request on it. What this means in the code:

- The CSS of the theme and the brand is written in a `<style nonce>` by the server. Nothing writes styles with
  JavaScript at run time except the libraries listed below, and those get the nonce too.
- The nonce reaches the client libraries that insert a style on their own (the scroll lock of the dialogs and the viewport
  of the select) through `__webpack_nonce__` and the `nonce` prop of that viewport; both are set from the nonce of the
  page (`src/instrumentation-client.ts` and `src/lib/security/page-nonce.ts`).
- No code is built from text (`eval`, `new Function`), so `script-src` has no `unsafe-eval`. zod runs in `jitless` mode
  for that reason.
- A test of the mock suite (`e2e/console.spec.ts`) opens the main screens in light and dark, uses the menus and fails on
  any CSP violation or `console.error`.

**One exception, with its reason:** `style-src-attr` keeps `unsafe-inline`. It only covers the `style="..."` attribute of
an element, never a `<style>` or a script. The attributes come from Radix (it positions menus and popovers with inline
styles, also in the server HTML) and from widths and colors that are values, not code (a progress bar, the accent of a
brand). Replacing them would mean a class per possible value or giving up those libraries; a style attribute cannot run
code, and it is the common position of apps that use these libraries. If your own review forbids it, remove that
directive in `src/lib/security/csp.ts` and fix the violations the console test reports.

> **Which one do I choose?** Keep the exception unless a rule of your company or a certification asks for no inline
> styles at all. Removing it is safe for scripts but costs work in every component that sets a width or a position.

To report a vulnerability, contact the maintainers privately (see the security policy of the Tenshi backend); do not
open a public issue.
