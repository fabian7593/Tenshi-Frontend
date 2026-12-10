# Quality

## 1. Tests

| Level             | Tool                                                  | What                                                                                                                     |
| ----------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Unit              | Vitest                                                | Pure functions: session sealing, renewal, CSP builder, error mapping, nav filter, generator output                       |
| Component         | Vitest + Testing Library                              | Each component of `components/ui` and each screen: accessible names, states (loading, empty, error, no access), keyboard |
| Contract          | Vitest                                                | Generated schemas accept the examples of the OpenAPI document; `contract sync --check`                                   |
| End-to-end (fast) | Playwright + mock backend generated from the contract | Journeys of each phase in Chromium, Firefox and WebKit                                                                   |
| End-to-end (real) | Playwright + Tenshi backend + MariaDB in the CI       | The same journeys against the real backend version declared in `contract/VERSION`                                        |
| Accessibility     | axe-core in Playwright                                | Every page of the journeys, both themes                                                                                  |
| Responsive        | Playwright                                            | 320 to 2560 px: no horizontal scroll, nothing cut                                                                        |
| Security          | Scripts                                               | Secret scan of the build with canary values, headers of every route, no source maps                                      |
| Performance       | Playwright + Web Vitals                               | LCP under 2.5 s, CLS under 0.1, INP under 200 ms on the main pages; JavaScript budget per route                          |

Every acceptance criterion of a phase names its test.

**Browsers.** The CI runs the end-to-end suite in Chromium, Firefox and WebKit on every pull request, and nothing merges
without the three. On a developer machine `npm run e2e` runs only Chromium (about three times faster);
`npm run e2e:all` runs the three when a change touches browser-specific behavior (layout, focus, dialogs, fonts).

**Real-backend suite (phase 2b.4).** `npm run e2e:real` (`playwright.real.config.ts`, `e2e/real/`) runs the main paths in
Chromium against the real backend and MariaDB: it starts both, reads the emails from the outbox, validates what the browser
receives and what the backend answers against `contract/openapi.json`, and never deletes data (test plans are archived).
It skips itself without `TENSHI_BACKEND_DIR` and `TENSHI_E2E_REAL_ENV`. **Rule: every phase that adds a main path (a
payment, a role, a screen that changes money or access) adds its path to `e2e/real` in the same phase.** See
`docs/en/testing.md`.

**Phase 2f (hardening) notes.** The real suite also runs a second copy of the web on port 3103 (`web-copies.spec.ts`: two
copies renew one expired session at once; the backend grace answers the same successor) and checks the visitor IP the
backend records (`visitor-ip.spec.ts`, with `TENSHI_TRUSTED_PROXY_KEY` in the settings file; the CI job makes a fresh key
each run with `openssl rand -hex 32`). `e2e/console.spec.ts` (mock) fails on any CSP violation or `console.error` in light
and dark. `tf docs screenshots --check` is the fast hash check; `--compare` takes the screenshots into a temporary folder and
compares them with a tolerance (`scripts/cli/gallery-compare.ts`, pure and tested) without touching the repository. The
`--check` and `--dry-run` flags that Windows PowerShell lets npm swallow are restored from `npm_config_*` (`withNpmFlags`).
`docs/en/testing.md` has the table of which path is tested where. The receipt limits come from
`billing.proof_max_bytes` and `billing.proof_types` of the capabilities (defaults 5 MB and four types). Limit periods are
`day`, `week`, `month` and `lifetime`, as the backend writes them (its contract still lists `year` and `total`: reported).

## 2. CI (GitHub Actions)

`npm ci` → audit → typecheck → lint → messages complete → contract check → map check → unit and component tests →
build with canary secrets → secret scan → end-to-end with mock (3 browsers) → end-to-end with the real backend →
Docker build and smoke test. Read-only permissions, no secret of the account, DCO check on pull requests (same as the
backend).

## 3. Definition of done (each phase)

1. Every acceptance criterion passes its test; `npm run tf -- check` is green.
2. Coverage of `lib/` and `features/*/actions` and `dal` at least 90 %.
3. Screens checked at all widths, in both themes and in the five languages; axe without violations.
4. Texts written in the five languages (`npm run messages` without warnings), docs updated (English and Spanish) and the map
   regenerated.
5. Independent review against the specs and the constitution: no open finding.
6. **Owner gate** for visual or relevant behavior changes: a short summary, how it works, and the app running locally
   (`compose` or `npm run dev` with the backend) for the owner to try. The next phase starts only after the owner's
   approval, unless the owner said it may go ahead.

## 4. Token budget

Each phase starts only if the weekly usage is under 90 % and the phase fits; the work stops before reaching 90 % unless
the owner says otherwise.
