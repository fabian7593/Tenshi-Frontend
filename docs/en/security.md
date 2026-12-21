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
- **Origin checks** on every mutation (the address of the app, or [the domain of the company](#the-domain-of-a-company)), safe redirects (`returnTo`), and rate limits of the backend that see the real IP
  of the visitor (`TENSHI_FRONTEND_TRUSTED_PROXY_HOPS`).
- **The configuration file has no secrets.** Part of it reaches the browser, so a key or a value that looks like a
  secret is refused, and the messages never print values.
- **A file of the company is downloaded through the web.** The browser asks this web, never the backend: the token does not travel to
  it. Reading a source on the screen and taking its file home are two permissions: the second one is `rag.download`, which the owner and
  the admin have by default. Each download is written in the audit log, always arrives as a file to save (never as a page of this site)
  and nothing is kept on the way. See [opening and downloading a file](ai.md#opening-and-downloading-a-file).
- **Logs** hide tokens, passwords and personal data.
- **Dependencies**: `npm audit`, a license check of every package (permissive licenses only) and a CI that uses none of
  your secrets.
- **No internal text reaches a person.** Errors are shown from their stable codes with the web's own words; the
  backend's `info`, field and column names, engine codes and stacks never appear on a screen
  ([Architecture](architecture.md)).
- **Features are server decisions.** A hidden feature is also refused by its page (404), and the backend still judges
  every request.

## The domain of a company

When a company opens the app at [its own domain](branding-and-agency.md#your-own-domain), the same web answers at several addresses.
This is what keeps each one apart:

- **One function says whose address it is**, for every page, form and file. A name that is not yours nor a checked domain opens
  nothing, and if the backend does not answer, nobody guesses.
- **Each address has its own session.** The cookie belongs to that name alone, so signing in at one does not sign you in at
  another, and a cookie copied by hand opens nothing in another company.
- **A form only counts if it was sent from the same address.** A page at the domain of one company cannot send anything to the main
  address nor to another company.
- **Only the people of that company enter**, and for an agency those of its client spaces. The others are signed out at once and read
  why.
- **No redirect leaves the address**, and nothing that a visitor writes in a header decides where one goes.
- **Made-up names cost nothing.** The answers of the backend are remembered for seconds and the questions have a limit for each
  visitor (by IP address), so whoever tries a thousand names does not close the door to a customer who just arrived.
- **When the backend does not answer** and nothing is remembered, the visitor reads «We could not load this page» with a button to
  try again, and search engines read a `503`: come back later, nothing is broken.
- **The certificate of a name is only asked for a checked domain** in use ([Deployment](deployment.md#the-padlock-of-your-domain)).

Two things depend on you: the proxy in front has to write `X-Forwarded-Host` itself (or leave only `Host`), and
`TENSHI_FRONTEND_TRUSTED_PROXY_HOPS` has to be the real number of proxies. With the two lines of `.env` both are already right.

> **Is this standard?** Yes. One app at many addresses, a session for each one and a check of where every form comes from is what
> OWASP recommends and what Shopify or Vercel do with the domains of their customers.

## Two tabs of the same browser

The owner has two companies, A and B. She has company A open in one tab, and in another one she changes to company B. The session is
one for the whole browser, so from that moment it is in company B, while the first tab still says company A. If she pressed **Pay** there, what would be
charged?

**Nothing.** Every page carries written for whom it was drawn: the account, the company and whether it is a support visit. The
browser sends it with everything that page asks for, and the server compares it with the session **before any code of the app
runs**. If they are not the same, nothing is written, charged, read or downloaded.

What the owner sees in the first tab, almost always before she touches anything:

> **You switched to company B in another tab.** This tab still shows company A.
> [Back to company A] [Continue in company B]

- **Back to company A** leaves the page as it was, with what she was typing. Now the other tab is the one that tells her.
- **Continue in company B** opens the start page of company B.
- If she had already pressed something before the window came out, it adds: «Nothing was done or charged.»
- The window cannot be closed without choosing: the page under it is of somebody the session is not working for any more.
- Who works in one company, or an app with no companies, only sees it when the session is closed or another account signs in.

**What if the session is closed in the other tab?** The owner signs out in one tab at the end of the day. The other one, still with
company A on it, says so at once:

> **Your session was closed.** This tab still shows company A.
> It was closed in another tab of this browser. Sign in to go on.
> [Sign in]

**Sign in** asks for her account and comes back to the same page. Nobody who sits at that computer afterwards can do anything with the
page that was left open: without a session, whatever it asks for ends at the sign-in.

**And if nobody closed it there?** A session also ends by itself after a time without use, and it can be closed from another device. Then the
window does not say that another tab did it:

> **Your session ended.** This tab still shows company A.
> Sign in again to go on.
> [Sign in]

The web tells one from the other with a small cookie (`tenshi_signed_out`, httpOnly, one day, only a `1`): it is written when the session is
closed from this browser and removed when a new one starts.

| What happened in the other tab                                  | The window says                                                              | She can                                        |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------- |
| She changed company                                             | «You switched to company B in another tab»                                   | Go back to company A, or continue in company B |
| She signed out                                                  | «Your session was closed»                                                    | **Sign in**                                    |
| Nothing: the session ran out, or was closed from another device | «Your session ended»                                                         | **Sign in**                                    |
| Another account signed in                                       | «You signed in as … in another tab»                                          | **Continue** with that account                 |
| A support visit started or ended                                | «You entered company B as support in another tab», «The support visit ended» | Continue, or go back when it is possible       |
| She is in no company any more                                   | «You are no longer in company A»                                             | **Continue**                                   |
| The web could not tell what changed                             | «This page is out of date»                                                   | **Reload**                                     |

**What do I do for my own screens?** Nothing. A new action, also the ones the generator writes, is behind that door from the first day,
because the door is in front of all of them and not inside each one. Only a **file to download** needs a word: its address goes through
`useFileAddress` and its route in the list of `src/lib/drawn-for/mark.ts`. A test fails if you forget it.

**And what a page reads by itself, on a timer?** Use `peekContext()` instead of `requireContext()`: it answers `null` when the session is not
good any more, and never sends the person to sign in while they are typing.

**What works without a page?** Opening something that only reads: a file whose link is in an email or a bookmark (a receipt, an
export) downloads as always, for the company of the session, because no page was promising another thing. Nothing that writes works
without the mark, wherever it comes from.

> **Is this standard?** The problem is well known (it is the "confused deputy" of OWASP). Many apps put the company in the address
> (`/acme/billing`); this one compares the page with the session, which protects the same and leaves the addresses short.

## Styles and the CSP

The policy has a nonce on `script-src` (with `strict-dynamic`) and on `style-src`: a `<style>` or a
`<script>` runs only if the server put the nonce of that request on it. What this means in the code:

- The CSS of the theme and the brand is written in a `<style nonce>` by the server. Nothing writes styles with
  JavaScript at run time except the libraries listed below, and those get the nonce too.
- The nonce reaches the client libraries that insert a style on their own (the scroll lock of the dialogs and the viewport
  of the select) through `__webpack_nonce__` and the `nonce` prop of that viewport; both are set from the nonce of the
  page (`src/instrumentation-client.ts` and `src/lib/security/page-nonce.ts`).
- **The nonce that counts is the one of the document, not the one of the last request.** When a person moves inside the app
  (signs in, changes company), the page is not loaded again and the browser keeps the first nonce, while the server already
  works with a new one. A `<style>` of a layout or a page that can arrive that way is written with `BrandStyle`
  (`src/components/shell/brand-style.tsx`), which keeps the nonce of the document; a bare `<style nonce>` would be refused in
  silence. `e2e/brand-color.spec.ts` covers it.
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
