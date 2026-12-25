# Tooling and generation

The same idea as the backend: **scripts do the repetitive work, people and agents decide**. A new screen for a
backend module should take one command and a review, not a long prompt.

## 1. The CLI (`npm run tf -- <command>`)

| Command                                                                                | What it does                                                                                                                                                                                                                                                                                             |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `contract sync --from=<backend folder> \| --url=<backend>/openapi.json`                | Copies the `openapi.json` of the backend into `contract/`, generates `contract/types.generated.ts` and `contract/schemas.generated.ts` (zod) and writes the backend version in `contract/VERSION`. `--check` fails when the committed files are old                                                      |
| `generate feature <module> [--area=app\|org\|platform] [--spec=file.json] [--dry-run]` | Creates `features/<module>/` from the operations of the module in the OpenAPI document: DAL per operation, Server Actions, schemas, list page with DataTable, detail, create and edit forms, delete confirmation, `nav.ts` (permissions from `x-permission`), messages in English and Spanish, and tests |
| `generate screen <module>/<name> --kind=list\|detail\|form\|wizard\|dashboard`         | Adds one screen to an existing feature                                                                                                                                                                                                                                                                   |
| `map`                                                                                  | Writes `.tenshi-frontend/map.md` and `map.json`: features, routes, permissions, backend operations used, tests. A test fails when it is old                                                                                                                                                                   |
| `doctor`                                                                               | Checks the environment and the configuration: names, never values                                                                                                                                                                                                                                        |
| `check`                                                                                | Everything the CI runs: typecheck, lint, tests, messages complete in every language, contract, map, secret scan                                                                                                                                                                                          |

### It asks before it writes

Not every screen is a form. Before generating, the command (interactive) or the skill (with an AI agent) asks:

1. **What the screen is for**: a read-only list, a detail, a dashboard or report (charts and numbers), a full
   create/read/update/delete set, or a step-by-step flow. A read-only screen uses only the `GET` operations.
2. **Which operations** of the module to include (it lists them from the contract).
3. **Which area** (Workspace, Organization, Platform) and **who should see it**. It shows which roles of the backend
   hold the `x-permission` of each chosen operation and warns when a chosen role lacks one (the screen would be empty
   or refused for it).
4. Columns, filters and the main action, with defaults taken from the contract.

The answers are saved as a spec file (below), so the same screen can be generated again without asking.

### Knowing the roles of the backend

| Source                                 | Gives                                                                              | Needs                                                                                                                                         |
| -------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `contract/openapi.json`                | The permission of each operation (`x-permission`) and its module (`x-role-module`) | Nothing                                                                                                                                       |
| The backend repository next to the web | `.tenshi/map.md` (routes, permissions) and the default roles that the modules seed | **Recommended layout**: both repositories in one folder (`my-saas/tenshi` and `my-saas/tenshi-frontend`), and the agent with access to that folder |
| A running backend (development)        | The real roles, including the ones the super admin created (`GET /roles`)          | `npm run tf -- roles` signs in with the development super admin read from `.env.local` (never from arguments)                                 |

The generator is deterministic: the same contract gives the same files. It writes only `*.generated.ts` files and
the files that do not exist yet; hand-written files are never overwritten. `--dry-run` prints the plan.

### What the generator reads from the contract

| OpenAPI                    | Used for                                                                        |
| -------------------------- | ------------------------------------------------------------------------------- |
| `tags` and `x-role-module` | The feature the operation belongs to                                            |
| `x-permission`             | `requires` of the menu entry, the check in the Server Action, the buttons shown |
| Request schema             | Form fields, zod validation, required marks, limits                             |
| Response schema            | Table columns, detail fields, types                                             |
| `enum`, `x-list`, `x-relation` | A choice: fixed in the code, edited in Platform › Lists, or a row of another table |
| `format: date` / `date-time` | A day of the calendar, or a moment on the clock of the project |
| `page`, `size` parameters  | Server pagination of the DataTable                                              |
| Other query parameters | Filters of the list, for the fields with `enum` or `x-list` |
| Error responses            | Entries of `errors.ts`                                                          |

### Spec files (like the backend's `generate --spec`)

A JSON file can describe what the contract does not say: which columns to show first, labels, field order, the
icon, the area, which actions need a typed confirmation.

```json
{
  "module": "webhooks",
  "area": "platform",
  "icon": "webhook",
  "list": { "columns": ["url", "events", "enabled", "created_at"], "search": "url" },
  "form": { "order": ["url", "events", "enabled"], "help": { "url": "webhooks.form.url.help" } },
  "confirm": { "delete": "typed" }
}
```

## 2. Skills and rules for AI agents (`.claude/skills`, `AGENTS.md`)

| Skill                 | Does                                                                                                                                                                                |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tenshi-frontend-feature`  | Builds the screens of a backend module: reads the map and the contract, runs `generate feature`, adjusts with a spec file, adds hand-written pieces only where needed, runs `check` |
| `tenshi-frontend-screen`   | Adds or changes one screen following the design system                                                                                                                              |
| `tenshi-frontend-contract` | Syncs the contract after a backend change and lists what broke                                                                                                                      |
| `tenshi-frontend-landing`  | Asks what the SaaS sells, recommends a kind of public page, writes its words and turns it on ([150](150-landing.md))                                                                |
| `tenshi-frontend-review`   | Reviews a phase against the specs and the constitution (independent reviewer)                                                                                                       |
| `tenshi-frontend-ui-check` | Takes screenshots at the tested widths in both themes and runs the accessibility checks                                                                                             |

`AGENTS.md` and `.claude/rules/` hold the standard in short form: layers, naming, how to add a feature, what never to
do (secrets in the browser, role ids, text in code). The skills ask the person when a decision is theirs and run the
scripts; with no LLM at all, the same commands work by hand.

Later (phase 5): a Claude Code plugin that bundles the skills of the backend and the web.

## 3. Backend awareness

- The contract (`contract/openapi.json`) is the only description of the backend that the web uses.
- If the backend repository is next to the web (`../Tenshi`), `contract sync --from=../Tenshi` reads it and its
  `.tenshi/map.md` (modules, routes, permissions).
- The CI of the web checks that the contract matches the backend version it declares, and runs the end-to-end tests
  against that backend version.
