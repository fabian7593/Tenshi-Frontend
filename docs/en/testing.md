# Testing

| Command                                  | What it runs                                                                         |
| ---------------------------------------- | ------------------------------------------------------------------------------------ |
| `npm test` / `npm run test:coverage`     | Vitest: units, components, Server Actions, the CLI, the templates and their contrast |
| `npm run typecheck`                      | TypeScript, strict                                                                   |
| `npm run lint` / `npm run format:check`  | ESLint (with the layer rules and jsx-a11y) and Prettier                              |
| `npm run messages`                       | Fails when a message is missing in a language                                        |
| `npm run licenses`                       | Checks the license of every dependency                                               |
| `npm run tf -- contract sync --check`    | Fails when `contract/` is older than the backend                                     |
| `npm run tf -- config schema --check`    | Fails when the JSON Schema is older than the zod schema                              |
| `npm run tf -- docs screenshots --check` | Fails when the gallery is older than the templates                                   |
| `npm run secret-scan`                    | Builds with canary values and searches the output                                    |
| `npm run e2e`                            | Builds and runs Playwright in Chromium against the mock backend                      |
| `npm run e2e:all`                        | The same in Chromium, Firefox and WebKit (the CI does this)                          |
| `npm run e2e:real`                       | Builds and runs the main paths in Chromium against the REAL backend (see below)      |
| `npm run tf -- check`                    | Everything the CI runs, in the same order                                            |

## The contrast test

`src/lib/design/templates.test.ts` runs the WCAG AA pairs (text on every surface, on the accent, on danger, the sidebar)
for the three templates in both themes, and for several accents chosen by a creator. `config check` runs the same on
your configuration.

## End-to-end tests

The browsers are never downloaded by this project: set `PLAYWRIGHT_BROWSERS_PATH` to a folder that has them (the CI
installs them on its runner with `npx playwright install`). The mock backend lives in `e2e/mock-backend` and uses
invented users and test-only values; it answers `GET /app/capabilities` and `GET /me/context` like Tenshi 2.1.

If a `next dev` is running in the same folder, build somewhere else so you do not break it:
`TENSHI_FRONTEND_DIST_DIR=.next-e2e npm run e2e` (any `.next-<name>` folder works).

### The two end-to-end suites

| Suite                     | Where                | Against                      | Browsers                            | Runs                                           |
| ------------------------- | -------------------- | ---------------------------- | ----------------------------------- | ---------------------------------------------- |
| Mock (`npm run e2e`)      | `e2e/*.spec.ts`      | `e2e/mock-backend`           | Chromium (CI: also Firefox, WebKit) | On every change, fast, no services             |
| Real (`npm run e2e:real`) | `e2e/real/*.spec.ts` | The real backend and MariaDB | Chromium                            | Before a release, and in the CI job `e2e-real` |

The mock suite checks every screen and state quickly, including ones the real backend cannot produce on demand. The real
suite checks that the main paths work with the real thing: real database, real emails (read from the outbox), the fake
payment provider, the real rules. It is slower, so it covers the paths that make or lose money and does not repeat what
the mock suite already covers. **Each future phase adds its main path to `e2e/real`.**

### Run the real suite, step by step

1. Have a backend folder of the version in `contract/VERSION`, with its dependencies installed, and a MariaDB the backend
   can use (the suite runs the backend `npm run setup -- --yes`, which is safe to repeat, and then `npm run dev`).
2. Write a settings file (`KEY=value` lines) outside the repository. It needs the port of the backend
   (`TENSHI_PORT`), its API key (`TENSHI_SECRET_API_KEY`), the web session keys (`TENSHI_FRONTEND_SESSION_KEYS`), the
   super admin (`TENSHI_SUPER_ADMIN_EMAIL`, `TENSHI_SUPER_ADMIN_PASSWORD`), the email folder
   (`TENSHI__EMAIL__OUTBOX_DIR`, with `TENSHI__EMAIL__PROVIDER=outbox`), the database and JWT settings of the backend,
   multi-tenancy with seats, and `TENSHI__COMPANY__FRONT_END_HOST` (the web address, `http://localhost:3102` by default).
3. Point to both and run:

```
TENSHI_BACKEND_DIR=/path/to/backend TENSHI_E2E_REAL_ENV=/path/to/e2e-real.env npm run e2e:real
```

| Variable              | Meaning                                                                           |
| --------------------- | --------------------------------------------------------------------------------- |
| `TENSHI_BACKEND_DIR`  | Folder of the backend. Without it the suite skips itself and says what is missing |
| `TENSHI_E2E_REAL_ENV` | The settings file of step 2. Without it the suite skips itself                    |

The command builds the web in its own folder (`.next-e2e-real`, so the cached prices of the mock suite never leak into
it), starts the backend on its port and the web with `next start` on port 3102, and runs one test at a time. The
payment return and cancel addresses are set by the code; the backend rate limit is raised for the run because the web
calls the backend from a single address. Ports taken by something else stop the run with the number of the port: the
suite never stops a process. A full run takes about four minutes.

**Money paths (2c.1).** `e2e/real/billing-money.spec.ts` pays through the hosted page of the fake provider (`Pay once`, then the next period for the amount `subscription.next_charge.total`), through 3-D Secure (`fake_tok_3ds`, the page of the bank served by the backend), with a coupon the super admin makes, by transfer with a receipt (approved by the super admin), and reads the receipt and its PDF. The hosted pages need `COMPANY.BACKEND_HOST` in the backend settings (the CI job sets it to `http://localhost:4020`). The mock suite has `e2e/payments.spec.ts` for the same paths, plus a double click, 390 px, light and dark accessibility and the keyboard.

**Payments of the platform (2c.2).** `e2e/real/platform-payments.spec.ts`: the super admin approves a transfer from `/platform/payments` and the plan starts, gives back part of a card payment (the amounts shown are the backend's), and makes a coupon that a customer uses in the checkout and that is then archived. The mock suite has `e2e/platform-payments.spec.ts` (approve, reject with a reason, total and partial refunds, a refund left open and its resolution, coupons, who cannot enter, 390 px, light and dark, keyboard). To try the real providers by hand: [sandbox guide](payments-sandbox.md).

**Data.** Nothing is deleted and no database is emptied. Every run makes its own accounts
(`e2e-<run>-<n>@example.com`) and its own plans; at the end, the plans whose code starts with `e2e-` are archived, never
deleted. The super admin of the settings file is the only existing account that is used.

**Emails.** The backend writes each email as a file in the outbox folder. `e2e/real/outbox.ts` finds the link of the
confirmation and of the invitation there by recipient, and the test opens it in the browser.

**What else is checked.** A guard fails any test when the web answers 5xx, when a response is not JSON, or when the API
key or the backend address appears in what the browser receives. Direct calls to the backend are validated against
`contract/openapi.json` by a small validator (`e2e/real/schema.ts`), so a field that differs from the contract fails the
test. The suite keeps no trace and no screenshots, because the super admin types a real password.

**If it fails.** Read the first error, not the last. A timeout while the servers start means the backend could not start:
run `npm run setup -- --yes` in its folder by hand and read its message. An error that says the port is in use means
something else listens there. A contract error names the route and the field. A failure in a single test can be repeated
with `npm run e2e:real -- e2e/real/<file>.spec.ts`; the other tests do not depend on it, except the two in
`plan-and-purchase` and the three in `subscription-changes`, which run in order.
