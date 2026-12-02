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
