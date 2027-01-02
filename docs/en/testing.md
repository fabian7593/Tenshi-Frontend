# Testing

| Command                                    | What it runs                                                                                                                                                                                                                              |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm test` / `npm run test:coverage`       | Vitest: units, components, Server Actions, the CLI, the templates and their contrast                                                                                                                                                      |
| `npm run typecheck`                        | TypeScript, strict                                                                                                                                                                                                                        |
| `npm run lint` / `npm run format:check`    | ESLint (with the layer rules and jsx-a11y) and Prettier                                                                                                                                                                                   |
| `npm run messages`                         | Fails when an active language lacks a message or a variable, or when a call `t("key")` leaves out the values its text asks for (`{name}`). Lists the texts of a new module still in English ([why](generator.md#texts-in-every-language)) |
| `npm run licenses`                         | Checks the license of every dependency                                                                                                                                                                                                    |
| `npm run tf -- contract sync --check`      | Fails when `contract/` is older than the backend                                                                                                                                                                                          |
| `npm run tf -- config schema --check`      | Fails when the JSON Schema is older than the zod schema                                                                                                                                                                                   |
| `npm run tf -- docs screenshots --check`   | Fails when the gallery is older than the templates (a hash, fast, writes nothing)                                                                                                                                                         |
| `npm run tf -- docs screenshots --compare` | Takes the screenshots into a temporary folder and compares them with the gallery, with a tolerance for render noise; never touches the PNG of the repository                                                                              |
| `npm run secret-scan`                      | Builds with canary values and searches the output                                                                                                                                                                                         |
| `npm run e2e`                              | Builds and runs Playwright in Chromium against the mock backend                                                                                                                                                                           |
| `npm run e2e:all`                          | The same in Chromium, Firefox and WebKit (the CI does this)                                                                                                                                                                               |
| `npm run e2e:real`                         | Builds and runs the main paths in Chromium against the REAL backend (see below)                                                                                                                                                           |
| `npm run tf -- check`                      | Everything the CI runs, in the same order                                                                                                                                                                                                 |

## The contrast test

`src/lib/design/templates.test.ts` runs the WCAG AA pairs (text on every surface, on the accent, on danger, the sidebar)
for the three templates in both themes, and for several accents chosen by a creator. `config check` runs the same on
your configuration.

## End-to-end tests

The browsers are never downloaded by this project: set `PLAYWRIGHT_BROWSERS_PATH` to a folder that has them (the CI
installs them on its runner with `npx playwright install`). The mock backend lives in `e2e/mock-backend` and uses
invented users and test-only values; it answers `GET /app/capabilities` and `GET /me/context` like the version in `contract/VERSION`.

**Your project speaks fewer languages, has another main language, or its own landing?** The tests read it: `e2e/project.ts` looks
at `tenshi-frontend-config.json` (with the same `TENSHI_FRONTEND__*` variables as the build) and at `content/landing`. A test of a
language you do not have is skipped and says so, and with `LANDING.ENABLED` the tests of the landing run on yours. They talk to the
app in English, so keep `en` in `I18N.LOCALES` to run them, even if it is not your main language.

**You say the news in your own words?** "News and offers" is not for everybody: where people look for a job, an offer is a job.
Change the sentence in `src/features/legal/messages` and `src/features/account/messages`; the tests read it from there (`phrase`).
For another sentence of yours, do the same in its test: `phrase("legal", "legal.news.label")`.

If a `next dev` is running in the same folder, build somewhere else so you do not break it:
`TENSHI_FRONTEND_DIST_DIR=.next-e2e npm run e2e` (any `.next-<name>` folder works).

The tests of [the domain of a company](security.md#the-domain-of-a-company) (`e2e/custom-domain*.spec.ts`) open the app at
invented names such as `app.acme-agency.test`. Nothing is written in the hosts file: the browser itself is told that those
names are this machine (`e2e/domains.ts`), which only Chromium can do. They need the whole Chromium, not only its headless
shell; `npx playwright install chromium` brings both.

### The two end-to-end suites

| Suite                     | Where                | Against                      | Browsers                            | Runs                                           |
| ------------------------- | -------------------- | ---------------------------- | ----------------------------------- | ---------------------------------------------- |
| Mock (`npm run e2e`)      | `e2e/*.spec.ts`      | `e2e/mock-backend`           | Chromium (CI: also Firefox, WebKit) | On every change, no services                   |
| Real (`npm run e2e:real`) | `e2e/real/*.spec.ts` | The real backend and MariaDB | Chromium                            | Before a release, and in the CI job `e2e-real` |

In the CI the mock suite runs in 15 jobs at once: each browser split in 5 parts (`--shard=1/5` to `5/5`), each part
with its own build and mock backend. One part takes about a quarter of an hour; the whole suite in one job would take
more than two hours, because the tests run one at a time. To run one part on your machine:
`npx playwright test --project=chromium --shard=2/5` (after `npx next build`).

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
it), starts the backend on its port and the web with `next start` on port 3102 (and a second copy of the web on 3103, for the test of several copies), and runs one test at a time. The
payment return and cancel addresses are set by the code; the backend rate limit is raised for the run because the web
calls the backend from a single address. Ports taken by something else stop the run with the number of the port: the
suite never stops a process. A full run takes about four minutes.

**Money paths (2c.1).** `e2e/real/billing-money.spec.ts` pays through the hosted page of the fake provider (`Pay once`, then the next period for the amount `subscription.next_charge.total`), through 3-D Secure (`fake_tok_3ds`, the page of the bank served by the backend), with a coupon the super admin makes, by transfer with a receipt (approved by the super admin), and reads the receipt and its PDF. The hosted pages need `COMPANY.BACKEND_HOST` in the backend settings (the CI job sets it to `http://localhost:4020`). The mock suite has `e2e/payments.spec.ts` for the same paths, plus a double click, 390 px, light and dark accessibility and the keyboard.

**Payments of the platform (2c.2).** `e2e/real/platform-payments.spec.ts`: the super admin approves a transfer from `/platform/payments` and the plan starts, gives back part of a card payment (the amounts shown are the backend's), and makes a coupon that a customer uses in the checkout and that is then archived. The mock suite has `e2e/platform-payments.spec.ts` (approve, reject with a reason, total and partial refunds, a refund left open and its resolution, coupons, who cannot enter, 390 px, light and dark, keyboard). To try the real providers by hand: [sandbox guide](payments-sandbox.md).

**Languages (2j).** `e2e/languages.spec.ts` against the mock: a browser in Japanese sees Japanese; a sign-up from a browser in Chinese sends `zh-CN`; one in Traditional Chinese sees the default language; Portuguese chosen in Preferences is there at the next sign-in; an invitation goes in the language of who invites; with one language there is no picker. `test/messages.test.ts` formats every text in the five languages, with one and with several. The mock takes the languages of the backend in `languages` of its `/__config`.

**Visitor IP and several copies (2f).** `e2e/real/visitor-ip.spec.ts`: the web forwards the visitor, the backend records it in the session (`ip_address` of `GET /me/sessions`) and a call without the key cannot make one up; it needs `TENSHI_TRUSTED_PROXY_KEY` in the settings file (and `TENSHI__SERVER__TRUSTED_CLIENT_IP__ENABLED=true`), and skips itself without it. The CI job writes a new key on every run (`openssl rand -hex 32`, masked in the log). `e2e/real/web-copies.spec.ts`: two copies of the web (3102 and 3103) renew the same expired session at once.

### Which path is tested where

Every path of money and of people has a test against the real backend (`e2e/real`) and, where it adds something, a faster one against the mock (`e2e`).

| Path                                                                                          | Real backend (`e2e/real`)                                                            | Mock (`e2e`)                                             |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| Registration, confirmation by email, sign-in                                                  | `plan-and-purchase.spec.ts`, `aa-smoke.spec.ts`                                      | `journeys.spec.ts`, `screens.spec.ts`                    |
| Terms and consents                                                                            | `consents.spec.ts`                                                                   | `consents.spec.ts`                                       |
| Company (creating, switching, clients)                                                        | `agency.spec.ts`                                                                     | `companies.spec.ts`, `platform-companies.spec.ts`        |
| Team (invitation, joining, read-only member)                                                  | `team.spec.ts`                                                                       | `members.spec.ts`, `roles.spec.ts`                       |
| Plans and prices (platform), price page                                                       | `plan-and-purchase.spec.ts`                                                          | `platform-plans.spec.ts`, `pricing.spec.ts`              |
| Subscription (trial, change, cancel, resume)                                                  | `payments.spec.ts`, `subscription-changes.spec.ts`, `platform-subscriptions.spec.ts` | `subscription.spec.ts`, `platform-subscriptions.spec.ts` |
| Seats paid per person (buy, add, lower, undo, invite with none left)                          | `seats.spec.ts`                                                                      | `seats.spec.ts`, `platform-plans.spec.ts`                |
| Texts by language (plans, credits, system notices)                                            | the backend tests them                                                               | `translations.spec.ts`, `system-notices.spec.ts`         |
| Checkout, hosted page of the provider                                                         | `billing-money.spec.ts`                                                              | `checkout.spec.ts`, `payments.spec.ts`                   |
| Checkout, 3-D Secure and declined card                                                        | `billing-money.spec.ts`, `payments.spec.ts`                                          | `payments.spec.ts`                                       |
| Transfer with receipt, approval                                                               | `billing-money.spec.ts`, `platform-payments.spec.ts`                                 | `payments.spec.ts`, `platform-payments.spec.ts`          |
| Coupons                                                                                       | `billing-money.spec.ts`, `platform-payments.spec.ts`                                 | `payments.spec.ts`, `platform-payments.spec.ts`          |
| What is charged, before paying (quote, balance, next charge, total 0, a try that was refused) | `billing-money.spec.ts` (the coupon in the total)                                    | `what-is-charged.spec.ts`                                |
| Two tabs, each with its own company                                                           | unit tests of `src/lib/drawn-for` and `src/lib/proxy`                                | `other-tab.spec.ts`                                      |
| Refund                                                                                        | `platform-payments.spec.ts`                                                          | `platform-payments.spec.ts`                              |
| Credits (packs, wallet, 402)                                                                  | `credits.spec.ts`                                                                    | `credits.spec.ts`                                        |
| Notices (trial ends, subscription ends)                                                       | `payments.spec.ts`, `subscription-changes.spec.ts`                                   | `notices.spec.ts`                                        |
| Business panel (metrics, cancel reasons)                                                      | `metrics.spec.ts`                                                                    | `platform-metrics.spec.ts`                               |
| Brand (white label, logo)                                                                     | `brand.spec.ts`                                                                      | `branding.spec.ts`                                       |
| Visitor IP                                                                                    | `visitor-ip.spec.ts`                                                                 | unit tests of `src/lib/tenshi`                           |
| Several copies of the web                                                                     | `web-copies.spec.ts`                                                                 | unit tests of `src/lib/session`                          |

The reminders that depend on the clock (the email that tells a customer to pay by hand some days before the period ends)
cannot be produced on demand in the real backend: the mock suite covers how the web shows them.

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
