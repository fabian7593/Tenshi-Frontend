# Generator and skills

A new screen for a backend module takes one command and a review. Scripts do the repetitive work; people and agents decide.

All commands work by hand. The examples use `npx tsx scripts/tf.ts`, the same as `npm run tf --`: it works in every terminal. On Windows PowerShell, the second one needs the double dash between quotes, `npm run tf '--' map`.

## Know the backend

| Command                                     | Does                                                                                                                          |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `npm run tf -- contract sync --from=<path>` | Copies `openapi.json` into `contract/` and generates types and zod schemas                                                    |
| `npm run tf -- map`                         | Writes `.tenshi-frontend/map.md` and `map.json`: features, routes, permissions, backend operations, tests. `--check` verifies |
| `npm run tf -- roles`                       | Reads the roles of the development backend into `.tenshi-frontend/roles.json`                                                 |

`roles` signs in as the development super admin with `TENSHI_DEV_ADMIN_EMAIL` and `TENSHI_DEV_ADMIN_PASSWORD` from `.env.local` (or the environment), never from arguments, and prints no value. A test fails when the map is old: run `map` after adding a feature, a route or a test.

`--from` is the **folder** of the backend (`--from=../backend`), not the file.

## Generate a feature

```
npx tsx scripts/tf.ts generate feature <module> [--kind=read-only|detail|dashboard|crud|wizard]
  [--area=app|org|platform] [--icon=<name>] [--spec=<file>] [--dry-run] [--defaults]
```

On a terminal it asks first: what the screen is for, which operations, the area and the columns. It lists every operation with its `x-permission` and, when `roles.json` exists, the roles that hold it. A read-only screen uses only the `GET` operations. The answers are saved in `.tenshi-frontend/specs/<screen>.json`; generate again with `--spec=` and no questions. `--defaults` skips the questions, and so does a run without a terminal (a CI, an AI agent).

**Which kind do I choose?**

| Kind        | When                                                            | Example                                |
| ----------- | --------------------------------------------------------------- | -------------------------------------- |
| `crud`      | People write the rows on this screen. **The usual one**         | Customers, orders, appointments        |
| `detail`    | Something else writes them; here they are only read, one by one | Orders that arrive from another system |
| `read-only` | A list is enough                                                | A price list                           |
| `dashboard` | Numbers and no rows                                             | The sales of the month                 |
| `wizard`    | One long form, in steps                                         | An enrollment                          |

Without `--kind` and without questions (`--defaults`) you get only the list: write `--kind=crud` when people have to create.

It writes, from the contract:

- zod schemas, the DAL call of the list and (for `crud`) one call per write operation, and Server Actions that check the permission with `can`;
- the list page with the standard `DataTable`, the route, `nav.ts` with the permissions, messages in every active language (see [Texts in every language](#texts-in-every-language)), and tests;
- the registration of the menu entries and messages.

Only `*.generated.*` files are rewritten; the rest are written only when they do not exist. They go through the formatter of the project. The result is deterministic.

### Where the screen goes

| Area       | Who opens it                    | For                                                        |
| ---------- | ------------------------------- | ---------------------------------------------------------- |
| `app`      | the people who use your product | their daily work: patients, orders, notes                  |
| `org`      | who runs a company              | the settings of the company, next to its members and roles |
| `platform` | you, who run the SaaS           | what is the same for everybody, and the operations         |

Without `--area`, a table where each company or each person has its own rows (`x-rows` in the contract) goes to `app`, and the
others to `platform`. An entry of the menu only shows to who holds the permission of its list.

### The icon and the card of the home

`--icon=` gives the entry its icon in the menu and in the home; without it, all your tables have the same one. For things of a
business there are `box`, `calendar`, `camera`, `cart`, `health`, `heart`, `note`, `paw`, `phone`, `pin`, `school`, `star`, `truck` and
`wrench`, besides the ones the app uses. A name that does not exist answers with the whole list. To add one, a line in
`src/components/shell/icons.tsx`.

The card of the home says the `description` of the messages of the screen: write there what it is for, in one sentence.

### A module with several tables

It gives **one screen per table**. `generate feature bookings`, with the tables `Appointment` and `BarberService`, writes `/app/appointment` and `/app/barber-service`, each one with its menu entry (in the settings of the company with `--area=org`); both hide when the module `bookings` is off. For only one, name the table: `generate feature barber-service`. A name that does not exist stops and lists the ones of the contract.

### What each field becomes

| In the backend                                               | On the screen                                                                                                                                                                                                             |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@ManyToOne` to another table (`x-relation` in the contract) | A list to **choose by name**, with search. The list and the detail show the name, never the id. It asks for the permissions to list that table (`get_all`) and to read one row (`get_by_id`): who lacks them sees no name |
| `date`                                                       | A calendar without a time: the same day in every country                                                                                                                                                                  |
| `datetime`                                                   | A calendar with the time, on the clock of the project (`PLANS.TIMEZONE` of the backend)                                                                                                                                   |
| `text` (`x-multiline`)                                       | A box of several lines. It is not a column of the list until you add it to `columns`                                                                                                                                      |
| `options` (`enum` in the contract)                           | A list with its values in words (`values.<field>.<value>` in the messages). Only a new version of the app changes them                                                                                                    |
| `list` (`x-list` in the contract)                            | A list with the options that whoever runs the SaaS edits in **Platform › Lists**. The screen always shows the name, also of an option that was removed. See [the lists of options](lists.md)                              |
| `user_id`, `tenant_id`                                       | Nothing: the backend writes them                                                                                                                                                                                          |

Not sure between `options`, `list` and another table? Ask who changes the options: [Which one do I choose?](lists.md#which-one-do-i-choose).

The list of the screen also filters by the fields `options` and `list` that the backend accepts as query parameters.

The name of the other table is its `name`, `title` or `label`, else its first text. To use another one, write it in the spec file: `{ "relationLabels": { "service_id": "code" } }`.

### What `crud` and `detail` add

- **Create and edit forms** (`components/<module>-form.generated.tsx`, routes `/new` and `/[id]/edit`) built from the `*Input` schema of the contract with the `src/components/ui` fields, in the same style as the profile and password forms: text, long text, number, date, list and switch fields, `required` and `maxLength` from the contract (including `allOf` with extra `required`). Empty required fields are refused before the call.
- **Backend refusals**: a 4xx answer with `data.field` shows its `info` under that field; with `data.reason` the text comes from `errors.reasons.<reason>` in the messages (add your own there), and without a known reason the backend `info` shows on top.
- **Detail page** (`/[id]`) with the `GET .../get` operation by id: every field of the row, with Edit and Delete only for who can.
- **Delete confirmation** (`components/<module>-delete.generated.tsx`): the existing `ConfirmDialog`, clear text, destructive button, loading state, and an error message if it fails.
- **Permissions**: every Server Action checks `can(...)`, and every piece (New button, row menu, Edit, Delete, each route) is hidden when the user lacks the permission.
- Messages (`fields`, `form`, `delete`, `errors`, `new`) in every active language and unit tests of the generated input schemas.

`detail` generates only the detail page; `crud` also generates the forms when the contract has the write operations (`POST .../add`, `PUT .../edit`, `DELETE .../delete`). The edit form needs the `get` operation. `messages/*.json` are written only when they do not exist: to get new keys in a feature generated before, delete its message files and generate again.

### Texts in every language

The generator writes one message file per active language (`I18N.LOCALES`), plus `en`, the one the others start from:

| Text                                                                                                                                                                                    | What you get                                                                      |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| The sentences every screen shares ("Save changes", "Delete this record?", "Not saved: fill in or fix…")                                                                                 | Already translated in en, es, pt-BR, zh-CN and ja, with the words of the glossary |
| The words of **your** module (title, labels, help, examples, reasons without a translation). The `labels` you gave the generator of the backend name its permissions, not these screens | In English in every file, and listed as untranslated                              |

The list lives in `.tenshi-frontend/untranslated.json` (commit it). `npm run messages` prints what is left, as a warning that does not fail:

```
WARNING  Texts still in English (listed in .tenshi-frontend/untranslated.json); translate them by hand:
 - src/features/invoice/messages/ja.json: title, columns.number, fields.number, help.number
```

Open the file of that language, write the text, and it leaves the warning by itself: a text that is no longer the same as the English one counts as translated. If the word is really the same in both languages ("Total", "Plan"), remove its key from `untranslated.json`.

Messages are never rewritten, so your translations are safe. **You turned a language on later?** Run the same `generate feature` command again: it creates only the file that is missing and registers it.

### Labels

In English the name of the screen (title, menu) is the `x-title-plural` of the row schema in the contract ("Credit packs"), else its `title`, else the technical name of the module.

In English the label of a field (columns, forms, detail) is the contract `x-label`, else `title`, else a short `description` (60 characters at most), else the humanized name. The other languages start from that same text.

### Help on each field

A field whose contract property has a `description` gets an ⓘ button next to its label (forms and detail). It opens with the mouse, the keyboard and a tap, and shows the help and the `example` of the property (a placeholder such as `"<code>"` is ignored). The texts go to `help.<field>` and `examples.<field>` in the messages.

While the backend does not describe its fields, list them in the spec file and write the texts by hand in the message files:

```json
{ "helpFields": ["code", "type"], "helpNoExample": ["type"] }
```

A field that the create input has and the edit input does not (for example a code that cannot change) shows as read-only text in the edit form.

### More spec options

All of them live in `.tenshi-frontend/specs/<module>.json`. Example (`notification.json`):

```json
{
  "module": "notification",
  "kind": "crud",
  "area": "platform",
  "fieldOptions": {
    "email_template": "capabilities:notifications.email_templates",
    "language": "capabilities:notifications.languages"
  },
  "protectedWhen": "is_system",
  "reasons": {
    "code_immutable": {
      "en": "The code cannot be changed after it is created.",
      "es": "El código no se puede cambiar después de crearlo."
    }
  },
  "detailActions": [
    { "component": "SendTestButton", "file": "send-test-button", "permission": "update" }
  ]
}
```

- **`fieldOptions`**: `"<field>": "capabilities:<path>"` turns a text field into a select whose options come from `/app/capabilities` (the path is dotted, for example `notifications.languages`). An optional field gets an empty option; a saved value that is no longer offered is kept.
- **`protectedWhen`**: name of a boolean field of the row (for example `is_system`). Those rows show a "System" badge in the table and the detail, and have no Delete.
- **`reasons`**: texts for the `data.reason` codes the backend sends (the contract does not document them). Give one text per language; only `en` is required, and a language without its text starts in English and is listed as untranslated. They go to `errors.reasons.<reason>` in the message files; the form shows them under the field and the delete dialog shows them too.
- **`detailActions`**: hand-written buttons placed in the detail page. `component` is the exported name, `file` the file in `components/`, and `permission` the operation that must be allowed (`update` is the edit permission).

### Required fields and errors

- Required fields show `*` next to the label (outside the `<label>`, so the accessible name stays clean) and carry `aria-required`. The form shows the note `requiredNote` ("Fields marked with * are required").
- A refused save shows `errors.invalid` on top ("Not saved: fill in or fix the marked fields") besides the message under each field.

### Booleans on the wire

MySQL and MariaDB answer `TINYINT` as `0`/`1` although the contract says boolean. The generated row schemas use `WIRE_BOOLEAN`, which accepts `true`/`false` and `0`/`1`, so a list does not fail to load because of it.

### Known limit

Documents cannot be generated: in the contract `GET /Document/get_all` answers `data: {}` without a row schema. The backend must type it; the generator says so and writes nothing.

## The table changed in the backend

You added a column, or another table to the module. Bring the contract and generate again with the same answers:

```bash
npx tsx scripts/tf.ts contract sync --from=../backend
npx tsx scripts/tf.ts generate feature customer --spec=.tenshi-frontend/specs/customer.json
```

The list, the form and the detail get the new field. The messages are never rewritten, so add its name by hand in `columns` and `fields` of `src/features/customer/messages/`, in each language. The part of the backend: [Add a column](https://github.com/fabian7593/Tenshi-Backend/blob/main/docs/en/core/modules-and-generator.md#add-a-column-to-a-table-you-already-have).

## One more screen

```
npx tsx scripts/tf.ts generate screen <module>/<name> --kind=list|detail|form|wizard|dashboard [--dry-run]
```

For example, `generate screen orders/today --kind=list` makes a page for the orders of today inside the feature `orders`. It is an empty start with the style of the app: you write what it shows.

Creates the screen and its route in an existing feature and adds its `title` and `description` to the message files of every active language. The title starts in English and is listed as untranslated.

## Skills for AI agents

In `.claude/skills/`, and in any project with the plugin (`/plugin marketplace add fabian7593/Tenshi-Backend`, then `/plugin install tenshi-frontend@tenshi`): `tenshi-frontend-feature`, `tenshi-frontend-screen`, `tenshi-frontend-contract`, `tenshi-frontend-landing`, `tenshi-frontend-review` and `tenshi-frontend-ui-check`. Each step is one of the commands above; the skill asks the person when a decision is theirs. `AGENTS.md` holds the standard in short form.

## Components page (development only)

`/dev/components` shows every component with its states, grouped in actions, forms, data, feedback, navigation and layers, with an index on the left (a menu on a phone) and buttons on top to switch the theme and the template. It answers 404 in production unless `TENSHI_FRONTEND_COMPONENTS_PAGE=1` is set (the end-to-end tests set it).
