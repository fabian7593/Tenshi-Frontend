# Constitution

These rules hold for every line of Tenshi Frontend. Changing one needs an architecture decision record (ADR) approved by
the owner. Reviews check them first.

## I. The backend is the source of truth

1. The web is built from the backend's `openapi.json` (**contract first**). Types and validation schemas of backend
   data are generated, never written by hand.
2. Roles, permissions, modules and the tenancy mode come from the backend at run time. The web never hard-codes a
   role id, a role code or a permission list; it only references permission keys (`user.get_all`) and `ui.*` keys.
3. A gap in the backend is fixed in the backend (see [080-backend-2.1.md](080-backend-2.1.md)), not worked around
   in the web.

## II. The browser never talks to the backend

1. Every call to Tenshi happens on the server of the web (Server Components, Server Actions, route handlers): the
   **backend-for-frontend (BFF)** pattern.
2. **No secret reaches the browser**: not in `NEXT_PUBLIC_*`, the bundle, the HTML, the React Server Components
   payload, URLs, logs or error messages. The CI proves it on every build.
3. Tokens live only in a sealed `httpOnly` cookie. **Credentials (passwords, 2FA codes) are never stored**, not even
   encrypted.

## III. Defense in depth

The interface hides what the user cannot do (comfort). The server of the web checks again before every call
(safety). The backend decides (authority). A missing check in one layer is a bug even if another layer catches it.

## IV. Module parity

Each backend module has one feature folder in the web with the same name. A feature appears only when its module is
on **and** the user holds one of its permissions or `ui.*` keys. Turning a module off in the backend removes its
screens without a deploy of the web.

## V. Generated first

Lists, details, forms and their wiring come from the generator (`npm run tf -- generate`). Hand-written code is for
what the generator cannot express, and it lives in files the generator never overwrites. Generated files are
committed and checked (`--check`) in the CI.

## VI. One standard everywhere

1. Every feature has the same shape (see [010-architecture.md](010-architecture.md)). Lint rules enforce the layers.
2. Features import interface pieces only from `@/components/ui`. That folder is the only place that imports the UI
   library, so the library can be replaced without touching a feature.
3. Short functions, files under 300 lines (generated files excepted), strict TypeScript, no `any`.

## VII. Accessible, responsive, international

1. **WCAG 2.2 AA**: keyboard for everything, visible focus, labels, contrast checked by tests, `axe` in end-to-end
   tests.
2. **320 px to 2560 px** without horizontal scroll; touch targets of at least 44 px.
3. **No user-facing text in code**: every string is a message key. English is the default; Spanish is complete.
4. **Light and dark themes** from the same tokens; the brand changes through tokens only.

## VIII. Tested

Every acceptance criterion has a test. Unit and component tests with Vitest; end-to-end with Playwright in Chromium,
Firefox and WebKit, against a mock backend (fast) and against a real Tenshi backend in the CI (true).

## IX. Safe dependencies

Exact versions, `ignore-scripts=true`, `npm audit` at high level blocks the CI. What the app ships and runs uses
permissive licenses only (MIT, Apache-2.0, BSD, ISC and their equivalents: 0BSD, MIT-0, BlueOak, CC0). Build-time
tools may be MPL-2.0 (for example the CSS engine of Tailwind) and browser data CC-BY-4.0 (`caniuse-lite`), because they
are not distributed with the app. No GPL, AGPL or LGPL code in the app or its image. `npm run licenses` enforces it.

## X. Spec-driven, with owner gates

No code without an approved spec. **Every visual change and every relevant change of behavior waits for the owner's
approval**, unless the owner says a step may go ahead without it.

## XI. Generic and open

The repository holds no personal data, no paths of a machine, no account names and no business-specific content.
Examples use `example.com` and invented data.

## XII. Token economy

Scripts before prompts: the generator, the project map and the checks exist so that people and AI agents read less
and write less. An agent reads `.tenshi-frontend/map.md` before reading code.

## XIII. A template, configured per project

Tenshi Frontend is a starting point for many kinds of products, not one product. Companies (multi-tenant), the shapes
of SaaS (personal, team, agency), roles per company, seats, payments and AI are chosen when a project starts and can
change later; many projects are a plain SaaS with no companies at all. Every feature says how it is turned on and off,
and how it behaves in each mode, and the web adapts to what the backend offers (`GET /app/capabilities`,
`/me/context`) instead of assuming it.

## XIV. Documented as it is built

A change is not finished until its documentation is: the docs in English and Spanish (what it does, how to configure
it, an example), the spec it follows, and the project map. The docs must stand on their own, at the level of detail of
a tutorial: the public site of Tenshi and its video tutorials are made from them, by people and by AI agents. Tenshi
Frontend and Tenshi 2.1 are a first release: there is nothing to keep compatible with, so the docs describe how things
work, not how they changed.

## XV. Clear code over clever code

Known design patterns, a clear architecture and the right data structures, written so that a junior developer can read
it, follow it and debug it: small functions with names that say what they do, one way to do each thing, comments that
say why.
