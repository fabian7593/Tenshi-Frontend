# Phase 1: foundation and base

Phase 1 is split in three parts, each with an owner gate. Every criterion names the kind of test that proves it
(U unit, C component, E end-to-end with mock, R end-to-end with the real backend, A accessibility, S security script).

Backend 2.1 items needed first: 1, 2 and 3 (1a); 5 (1b); 7 (1c). See [080-backend-2.1.md](../080-backend-2.1.md).

---

## 1a. Foundation

### Stories

1. As an **operator**, I start the web with `docker compose up` (backend, database and web) or with `npm run dev`
   next to a running backend, and `npm run tf -- doctor` tells me what is missing without showing values.
2. As a **user**, I sign in with my email and password and land on the area that fits my role.
3. As a **user with 2FA**, after my password I am asked for the code, and I get in with a valid code.
4. As a **user**, my session renews by itself while I work, and I am sent to sign-in (and back to my page) when it
   really ends.
5. As a **user**, I switch between light, dark and system themes and between English and Spanish; my choice is kept.
6. As a **user**, I see only the menu entries of the modules that are on and that my role allows.
7. As a **user on a phone**, everything works from 320 px with touch.
8. As a **user**, I sign out, or sign out of every device.

### Acceptance criteria

| #   | Criterion                                                                                                                                                                                                                                                                                  | Test    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- |
| 1   | With a missing or weak `TENSHI_API_KEY`, `TENSHI_FRONTEND_SESSION_KEYS` or `TENSHI_FRONTEND_ORIGIN`, a production start stops with the names of the problems; values are never printed                                                                                                               | U, S    |
| 2   | Sign-in with valid credentials sets one `httpOnly`, `SameSite=Lax` cookie (`Secure` and `__Host-` in production) and redirects: platform admins to `/platform`, organization owners and admins to `/org`, everyone else to `/app`                                                          | E, R    |
| 3   | Wrong credentials show the same message as an unconfirmed account (no account enumeration) and keep the email typed                                                                                                                                                                        | C, E    |
| 4   | When the backend answers `two_factor_required`, the challenge is kept in a sealed short-lived cookie (5 min) and the code screen appears; a valid code signs in; three wrong codes show the backend message                                                                                | E, R    |
| 5   | With less than 60 s left on the access token, the next navigation renews it with `POST /auth/refresh_token`; two tabs at once make one call                                                                                                                                                | U, E    |
| 6   | A refused renewal ends the session and redirects to sign-in with a safe `returnTo`; after signing in the user returns there; an external `returnTo` is ignored                                                                                                                             | U, E    |
| 7   | No page, HTML, RSC payload or static file contains the API key, the session keys or a token (canary build)                                                                                                                                                                                 | S       |
| 8   | Every response carries the headers of [020-security.md](../020-security.md) section 4; the CSP nonce changes per request                                                                                                                                                                   | U, E    |
| 9   | A POST to a route handler from another origin, or without `Sec-Fetch-Site` in production, answers 403                                                                                                                                                                                      | U, E    |
| 10  | The sidebar shows only entries whose module is on and whose permission the user holds; opening a hidden route by URL shows the "no access" state                                                                                                                                           | U, E, R |
| 11  | Theme and language changes apply without a full reload and survive a new sign-in (saved with `PUT /me/preferences`)                                                                                                                                                                        | E, R    |
| 12  | At 320, 375, 768, 1024, 1440, 1920 and 2560 px there is no page-level horizontal scroll and no visible scrollbar line on horizontal scrollers; under 768 px the phone structure (header block, cards, bottom tab bar with "More") is used; between 768 and 1024 px the sidebar is a drawer | E       |
| 13  | All pages of 1a pass axe with no violations in both themes; every control works with the keyboard; focus is visible                                                                                                                                                                        | A       |
| 14  | Sign out calls `POST /auth/logout` and clears the cookie; "sign out everywhere" calls `POST /auth/logout_all`                                                                                                                                                                              | E, R    |
| 15  | The command palette (Ctrl/Cmd + K) lists the screens the user can open and navigates with the keyboard                                                                                                                                                                                     | C, E    |
| 16  | A backend that does not answer shows the error state with "Try again", never a blank page                                                                                                                                                                                                  | C, E    |

---

## 1b. Account and platform base

### Stories

1. As a **visitor**, I register, receive the email, confirm my account from the link and sign in.
2. As a **user**, I recover my password from "Forgot password" and the link of the email.
3. As a **user**, I turn 2FA on (QR code and recovery steps), and off with a code.
4. As a **user**, I edit my profile, change my password and see my sessions, closing the ones I do not recognize.
5. As a **user**, I export my data, manage my consents and delete my account with a typed confirmation.
6. As a **platform admin**, I list, search, create, edit, deactivate and delete users, change their role and close
   their sessions.
7. As a **platform super admin**, I create roles, give them permissions grouped by module, and see who has each role.
8. As a **platform admin**, I read the audit log with filters.

### Acceptance criteria

| #   | Criterion                                                                                                                                                                                                                                                   | Test    |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| 1   | Register validates in the browser with the same zod schema as the server; the server answer appears per field                                                                                                                                               | C, E    |
| 2   | The confirm link opens a page of the web that calls the backend on its server and shows success or an expired link                                                                                                                                          | E, R    |
| 3   | Forgot password always shows the same message, whether the email exists or not                                                                                                                                                                              | E, R    |
| 4   | Reset password ends every session (backend) and sends the user to sign-in                                                                                                                                                                                   | R       |
| 5   | 2FA setup shows the QR code and the manual key, confirms with a code, and can be turned off only with a valid code                                                                                                                                          | E, R    |
| 6   | The sessions page marks the current session; closing another one removes it at once                                                                                                                                                                         | E, R    |
| 7   | Delete account needs the email typed exactly; the last super admin cannot delete itself (backend message shown)                                                                                                                                             | E, R    |
| 8   | The users table follows the table standard of [040-design-system.md](../040-design-system.md) section 7: search, filters (role, status), sort, server pagination, column visibility and priority, all in the URL; cards with the same controls under 768 px | C, E, R |
| 9   | Giving a role the actor does not fully hold shows the backend refusal (anti-escalation) as a clear message                                                                                                                                                  | R       |
| 10  | The permissions editor groups permissions by module and shows only modules that are on                                                                                                                                                                      | C, R    |
| 11  | Every destructive action asks for confirmation; irreversible ones ask for typed confirmation                                                                                                                                                                | C, E    |
| 12  | All screens of 1b pass the width, theme and axe checks of 1a                                                                                                                                                                                                | E, A    |

---

## 1c. Generator and skills

### Stories

1. As a **developer**, I run `npm run tf -- contract sync --from=../Tenshi` and get the contract, types and schemas
   of my backend.
2. As a **developer**, I run `npm run tf -- generate feature notification --area=platform` and get working list,
   detail and form screens with menu entry, permissions, messages and tests.
3. As an **AI agent**, I read `.tenshi-frontend/map.md` and use the `tenshi-frontend-feature` skill to build a feature with
   the scripts, asking the person only for real decisions.

### Acceptance criteria

| #   | Criterion                                                                                                | Test    |
| --- | -------------------------------------------------------------------------------------------------------- | ------- |
| 1   | `contract sync --check` fails when `contract/` is older than the backend's `openapi.json`                | U       |
| 2   | `generate feature` is deterministic: two runs give identical files; `--dry-run` writes nothing           | U       |
| 3   | Generated screens pass typecheck, lint, their tests, the width and axe checks with no hand edits         | U, E, A |
| 4   | Hand-written files are never overwritten; a re-run after a contract change updates only `*.generated.ts` | U       |
| 5   | The menu entry and the Server Actions of a generated feature use the `x-permission` of each operation    | U, R    |
| 6   | `map` lists every feature, route, permission and backend operation; a test fails when the map is old     | U       |
| 7   | Notifications and documents are generated as the proof, and their journeys pass against the real backend | R       |
| 8   | The skills and `AGENTS.md` work by hand too: every step they run is a documented command                 | Review  |
