# Phase 4: Platform operations (who decides what, files, imports, tasks, webhooks, email, logs, MCP, memory, the chat for the customers of your customer)

Status: **approved by the owner on 2026-12-20** (decisions d1 to d24 below, from the owner's answers of 2026-12-19 and
2026-12-20); step 1 in progress. Every step ends in the owner gate: summary, how it works, the app running locally,
approval.

Read first: [000-constitution.md](000-constitution.md) (XIII), [030-roles-and-navigation.md](030-roles-and-navigation.md),
[040-design-system.md](040-design-system.md), [110-saas-shapes-and-roles.md](110-saas-shapes-and-roles.md) and
[120-phase-3-ai.md](120-phase-3-ai.md) (d21 the context of a company, d23 memory, d26 the rules, d27 the chat for the
customers of a company). Backend guides: `CONFIGURATION` (`MODULES`, `FEATURE_FLAGS`, `WEBHOOKS`), `webhooks`, `uploads`,
`queue`, `mcp`, `ai-and-agents`.

## 1. Goal and non-goals

**Goal:** the operations of a Tenshi SaaS as screens anyone can use, and a system that stays simple while it grows:

- who decides what (the project, the super admin, a company, a person), written down, shown and tested;
- the screens of what the backend already has (files, imports, background tasks, webhooks, email, logs, cache, MCP);
- two new pieces of AI: memory across conversations, and the chat for the customers of your customer.

**Non-goals:**

- A visual builder of automations: that is the job of Zapier, Make or n8n, which receive the webhooks of this phase.
- A live chat with people of the company answering by hand (as Intercom's inbox): the chat of step 10 answers with the
  AI and can leave a message for the company; a human inbox is a later option.
- An email marketing tool (campaigns, lists, designs): the SaaS sends its own notices and announcements only.
- Any paid provider in the tests: the fake provider, and a real try only against a local model.

## 2. Who decides what (d1)

There are four levels. Each level decides only its own things, and can only narrow what the level above allows.

| Level | Who | Where | What it decides | Example |
| ----- | --- | ----- | --------------- | ------- |
| 1. The project | Whoever builds and runs the SaaS (the developer) | `tenshi-config.json` of the backend; `tenshi-frontend-config.json` of the web | **What exists**: modules, events, limits, providers, keys | Webhooks exist in this SaaS |
| 2. The super admin | The owner of the SaaS | The Platform screens (stored in the database) | **The business**: plans, prices, what each plan includes, coupons, credits, payments, the exam of the models | Only the Pro plan includes webhooks |
| 3. A company | Its owner or an admin | The company screens (`/org`) | **Their company**: members, roles, the AI of the company, its webhooks, its memory switch, its chat for customers | This company sends payments to its accounting system |
| 4. A person | Each one | Account (`/account`) | **Their own things**: language, theme, notices, their memory | This person wants the AI to remember their preferences |

Rules:

1. **Off in the project means it does not exist.** The backend answers 404 and the web shows it nowhere: not in the
   menu, the search of screens (Ctrl+K), buttons, links, emails or the super admin screens. The super admin sees it only
   in the read-only Modules screen (step 1), marked off, with an (i): "Turned on in the configuration of the project".
2. **The web never decides by itself.** It reads `GET /app/capabilities`, `/me/context`, `GET /ai/features` and the
   features of each module. `tenshi-frontend-config.json` can hide something the backend offers (`FEATURES.*: false`),
   never show something the backend does not have.
3. **Why turning a module on is not a button of the super admin:** a module needs code, tables, keys and providers
   ready on the server, so it is a decision of whoever deploys the SaaS. The super admin decides the business on top of
   what exists. Big products work the same way: a developer turns a product on in the project settings, and the people
   who run the business decide plans and prices in their dashboard.
4. **Not in the plan is not the same as off.** A module that exists but is not in the plan of a company shows with
   "Change plan" (as `not_in_plan` of phase 3); a module that is off shows nowhere.
5. **Without companies** (a SaaS for single people) level 3 does not exist: what a company decides is decided by each
   person for themselves, or by the super admin.

## 3. Steps

| Step | Screens | Backend |
| ---- | ------- | ------- |
| **1. Who decides what, and the menu as it grows** | The inventory of every switch with a test each (section 4.1); the grouped menu (4.2); Modules, read only, for the super admin | `GET /app/modules` for the super admin (new): each module, on or off, and what it is for |
| **1b. Small pending items** | "Examined on…" in the time zone of the person; example names out of the docs of the API; the old Playwright browsers deleted | Example names in the OpenAPI document |
| **2. Files** | The upload tray (pause, resume, cancel), wherever a file is uploaded; storage and limits for the super admin | `/uploads`, `/uploads/settings` |
| **3. Imports** | "Import" in the lists that have an importer: upload, match the columns, preview the errors, run; the history | `/imports`, `/imports/importers`; the text of a file (`/extractions`) is a state of the AI sources, not a screen |
| **4. Background tasks** | Each person: "My tasks" (imports, exports, reports); the super admin: every task, retry, cancel | `/jobs` (and its scope per person, new) |
| **5. Webhooks** | Integrations of the company and of the platform: add a destination in three steps, send a test, deliveries, send again; examples in the screen and the docs | A destination of a company, the catalog of events, more events, the plan (section 5.5) |
| **6. Email and notifications** | The email provider and a test email; the templates and the bell (review); an announcement to everyone, with preview; each person chooses which notices reach them by email | `/email/*`, notification templates |
| **7. Logs, cache and feature flags** | Logs in words with "Technical details" folded; the cache with "Clear"; the feature flags read only, described in words | `/Log/get_by_filters`, `/cache/*`, `GET /features` |
| **8. MCP** | "Connect your AI" for each person (tokens for Claude, ChatGPT, Cursor); "AI tools" of the platform (MCP servers) | `/mcp/tokens`, `/mcp/servers`, `/mcp/tools` |
| **9. Memory across conversations** | What the AI remembers: see, edit, delete; the switches of the company and the person | New (section 5.9) |
| **10. The chat for the customers of your customer** | The chat of a company on its own website, off by default | New (section 5.10) |
| Closure | Configuration, docs (en and es), 5 languages, full suites, the failures seen only on GitHub, demo, report, push both repositories | |

Backend gaps are written in [080-backend-2.1.md](080-backend-2.1.md) and done, with their tests and docs, before the
step that needs them. The web is pushed with each approved part; the backend at the closure of the phase.

## 4. Step 1 in detail

### 4.1 The inventory of switches (d2)

A switch is anything that turns a piece on or off: a module, a feature flag, an AI feature, a key of the web, what a
plan includes, a setting of a company or a person. The inventory is one table, kept in the docs
(`docs/en/WHO-DECIDES-WHAT.md` of the backend, next to `SAAS-MODELS.md`), with one row per switch:

| Column | Example |
| ------ | ------- |
| Switch | `MODULES.webhooks` |
| Level | 1, the project |
| What it turns on | Webhooks of the platform and the companies |
| Where it shows when on | Integrations (company and platform), the search of screens |
| What happens when off | Nothing shows; the backend answers 404 |
| Its test | `e2e/switches.spec.ts`, "webhooks off" |

Tests:

- **One test per switch**: with the switch off (a test backend configuration or the context of the session), the menu,
  the search of screens, the buttons and the route do not have it, and the route answers 404.
- **A check of the code**: every entry of the menu declares its module; every module of `MODULES` is either in the menu
  or in a short list of modules without a screen. A new module without its row in the inventory fails the check.

### 4.2 The menu as it grows (d3)

The platform menu already has 17 entries and this phase adds about 10. The menu gets groups that fold, remembered per
person:

| Area | Groups |
| ---- | ------ |
| Platform (super admin) | **People** (users, roles, companies) · **Business** (plans, subscriptions, payments, coupons, credits, metrics) · **AI** (AI, prompts, usage, the exam of the models) · **Operations** (background tasks, files, email and notifications, schedules, audit, logs, cache, modules) · **Integrations** (webhooks, AI tools) |
| Company (owner and admin) | Members · Roles · Billing · AI · **Integrations** (webhooks, connect your AI) |
| Workspace (everyone) | What the SaaS does, plus My tasks |
| Account (everyone) | Profile, security, preferences, What the AI remembers, Connect your AI |

Rules for every screen of the phase (d4):

- **Technical things live together in Integrations**, as the developers' section of the big products: a person who does
  not need them never meets them.
- **A group with one entry shows the entry alone; an empty group does not show.**
- **An empty screen says what it is for** and offers one button to start; an example where it helps.
- **An (i) on every field.** Nothing technical on screen: no codes, ids, JSON or status numbers. Where a technical
  detail helps (a delivery of a webhook), it lives folded under "Technical details".
- **One main action per screen.** Dangerous actions ask for confirmation and say what will happen.
- The search of screens (Ctrl+K) finds every screen, so nobody needs to learn the menu.

## 5. The steps in detail

### 5.2 Files (d5)

Uploading is not a place of its own: people upload where they work (a source of the AI, an import, a receipt). So
there is no "Files" menu entry for people. Instead:

- **The upload tray**, in the corner while something uploads: each file with its progress, Pause, Resume, Cancel; it
  survives a reload (resumable uploads, `tus`). It closes by itself when everything is done.
- **The super admin** sees the storage in use and the limits (`/uploads/settings`) in Operations, Files.
- What a file of a company belongs to: the company; a person sees only their own uploads in progress.

### 5.3 Imports (d6)

As the big products do it, an import starts from the list it fills: a list with an importer (`/imports/importers`)
shows "Import". Four steps in one sheet: **upload** the file (CSV), **match** the columns (suggested by their names),
**preview** with the rows that would fail and why, **import** (a background task). The result: "120 added, 3 with
errors", and "Download the rows with errors" to fix them and try again. The history is in My tasks.

### 5.4 Background tasks (d7)

- **Each person, My tasks:** what they started (imports, exports, reports, a summary of a conversation) with its state
  in words: waiting, working, done, failed, and what to do when it failed.
- **The super admin, Operations, Background tasks:** every task by state, Retry a failed one, Cancel one that has not
  started. A company admin does not see the tasks of the platform.
- Backend: `/jobs` gets a scope per person and per company (new).

### 5.5 Webhooks (d8 to d12)

**What it is, for the docs:** an automatic notice that the SaaS sends to another system when something happens; the
other system does what it wants with it. Example: "a payment was approved" → a row in a spreadsheet, the invoice in the
accounting system, a message to the sales channel.

**It connects to anything.** Tenshi does not connect to each tool: it sends a standard, signed request to an address
(HTTPS). Anything that receives one can use it: Zapier, Make or n8n (no code, thousands of apps behind them), Slack,
Discord or Teams (their incoming webhooks), a CRM, an accounting system, or the company's own server.

**Why it belongs in the framework (d8):** every platform that companies pay for offers it (Stripe, Shopify, GitHub,
HubSpot, Calendly), many buyers of a B2B SaaS ask for it, and Tenshi already has the hard part (the queue, retries,
signatures, the guard against private addresses). What is missing is small and listed below.

- **d9, a destination belongs to the company** (with companies): its owner and admins manage it
  (permission `webhook.manage`), and it receives only the events of that company. **Required test: a destination never
  receives an event of another company.** Without companies it belongs to the person, as today. The destinations of the
  super admin receive the events of every company, as today.
- **d10, a catalog of events:** each event has a stable name, a description in the 5 languages, an example of what it
  sends and a version. Only ids and small facts, never secrets or whole records. The first list:

  | Group | Events |
  | ----- | ------ |
  | Payments | `payment.succeeded`, `payment.failed`, `payment.refunded` (exist) |
  | Subscriptions | `subscription.activated`, `.renewed`, `.past_due`, `.canceled`, `.expired` (exist) |
  | Team | `organization.member_added`, `organization.member_removed`, `organization.invitation_accepted` |
  | Imports and tasks | `import.finished`, `import.failed` |
  | AI | `ai.run.waiting_approval`, `ai.run.finished`, `schedule.finished`, `schedule.failed` |
  | The chat for customers | `customer_chat.message_left` (step 10) |

  **The events of the SaaS itself:** a developer declares their own event in their module (for example
  `reservation.created`) and adds it to the catalog; the skill `tenshi-module` asks which events of a new module go out
  as webhooks. This is what makes the feature generic.
- **d11, on and off by level:** the project (`MODULES.webhooks`, and `WEBHOOKS.EVENTS`: which events exist), the super
  admin (which plans include webhooks, a feature of the plan), the company (its destinations and their events), and a
  Pause on each destination.
- **d12, the screens:**
  - Empty: what it is, in one sentence, and three examples to start (a spreadsheet, a chat channel, your own server).
  - **Add a destination**, three steps: **where** (paste the address the other tool gives you); **what** (choose the
    events, each with its description); **test** ("Send a test": arrived or did not, in words).
  - The list: each destination with its state (working; failing since a date; paused by itself after many failures,
    with a notice to the admins).
  - The deliveries of a destination: when, which event, the result in words, "Send again"; the detail folded.
  - The secret, shown once with Copy, and "Change the secret".
- **Docs:** "Webhooks: connect your SaaS to anything": what it is with an example; step by step with no code (a row in
  a spreadsheet with Zapier, Make or n8n when a payment arrives; a message in a chat channel when someone joins the
  team); with code (verify the signature in Node.js, Python and PHP); the retries; the catalog; how to add an event of
  your own.
- **Backend:** the company of a destination; the scope by company; the feature of the plan; the new events; the
  catalog with descriptions and examples (`GET /webhooks/events`); the pause after many failures, with its notice;
  `MAX_ENDPOINTS_PER_ORGANIZATION`.

### 5.6 Email and notifications (d13)

- **The super admin:** whether email works (provider connected or not) and "Send a test email"; the templates of the
  notifications and the bell (they exist: review them against the rules of 4.2); **an announcement**: to whom (everyone,
  a plan, the people of some companies), a preview in each language, a confirmation that says how many people get it.
- **Each person,** in Account, Notices: which notices also reach them by email. Notices that must arrive (security,
  payments) cannot be turned off, and say why.

### 5.7 Logs, cache and feature flags (d14)

- **Logs** (super admin): search by date, level, text and person; each row in words, the detail folded.
- **Cache:** what it holds, in plain names, and "Clear" with a confirmation that says what will be slower for a moment.
- **Feature flags:** read only, as Modules; each one described in words ("On for 20 % of people", "Only in the Pro
  plan"). They change in the configuration of the project.

### 5.8 MCP (d15)

Two directions, two places:

- **Connect your AI** (each person, Account, and Integrations of the company): a token that lets their own AI (Claude,
  ChatGPT, Cursor) use the SaaS with **their own permissions in their company, never more**. Create with a name and an
  end date, copy it once, see where it was last used, revoke. A ready block to paste into each client. **Required test:
  a token of one company never reads another company.**
- **AI tools** (super admin, Integrations): the MCP servers the AI of the SaaS may use: add, sync their tools, choose
  which tools the agents may call.
- The module `mcp` is off in the default configuration: everything here shows only when it is on.

### 5.9 Memory across conversations (d16 to d19)

**What it is:** the AI remembers useful facts about a person from one conversation to the next ("prefers the reports by
week", "works in the north branch"), as the memory of ChatGPT does.

**It does not depend on the model (d16).** The memory is text that Tenshi keeps in its own table and adds to the
instructions of each question, like the instructions of a company and of a person (d21 of phase 3). Any model reads
it: the local one in development, Groq (through the provider compatible with OpenAI), Anthropic, Gemini. Changing the
model keeps the memory. The model only has to propose what to remember in the automatic mode, a small extra request that
small models do well; the exam of the models (phase 3, step 5b) gets a question for it.

- **Where it lives:** a table `ai_memories` (company, person, the text up to 300 characters, where it came from: asked,
  automatic or edited, the conversation, dates, last used).
- **Never shared (d17).** By person and by company: a person who works in two companies has two separate memories.
  **Required test: a memory never reaches another person or another company.**
- **Three modes (d18),** `AI.MEMORY.MODE`, asked by the skill `tenshi-ai-setup`:

  | Mode | How it remembers | Cost | Like |
  | ---- | ---------------- | ---- | ---- |
  | `off` | Never | None | |
  | `explicit` (default) | Only when the person says "remember that…" or presses "Remember this" on a message | None | |
  | `automatic` | After a conversation the AI proposes what to keep, and says so in the chat with "Undo" | A small request, charged in credits and shown | ChatGPT |

  Limits: `MAX_ITEMS` (50), `MAX_CHARS_IN_PROMPT` (2,000: the most used first; with the module `vector` on, the most
  related to the question).
- **What it never keeps:** what the guardrails of sensitive data catch (cards, passwords, identity numbers, health),
  and the forbidden topics of the company. A memory never overrides the rules or the sources of the company.
- **Switches (d19):** the company turns it on or off for its people (the AI tab of the company); each person turns it
  on (off by default) in Account, Preferences; a chat can be private ("Do not use the memory in this chat").
- **Screens:** Account, What the AI remembers: the list, edit, delete one, delete everything, the switch. In the chat, a
  small line "Remembered: …" with Undo when something is kept.

### 5.10 The chat for the customers of your customer (d20 to d23)

**Who it is for:** the customers of a company, not its team. This is the sentence the docs and the screens use: **"the
customer of your customer"**.

| Who | Example (a SaaS for restaurants) | Account and role | Which chat |
| --- | -------------------------------- | ---------------- | ---------- |
| The super admin | The owner of the SaaS | Yes | The chat of the app |
| The owner of a company (your customer, who pays) | The owner of a restaurant | Yes, owner of the company | The chat of the app |
| The team of the company | The manager and the waiters | Yes, each with a role | The chat of the app |
| **The customer of your customer** | Someone on the website of the restaurant | **No: never signs in** | **This chat** |

They ask "do you have gluten-free dishes?" and the AI answers only with the files of the restaurant (its menu, its
hours). The restaurant pays it with its credits. This is what Intercom Fin, Zendesk AI or Tidio do. It only fits a SaaS
whose customers serve people of their own (shops, clinics, restaurants, support), so it is off by default.

- **d20, on and off by level:** the project (`MODULES.customer_chat`, off by default; the skill asks); the super admin
  (which plans include it, and how many conversations a month); the company (turns it on, writes the greeting, picks the
  color, the sources it may use and the websites where it may appear); the person: nothing, there is no account.
- **d21, safe by default:** it answers only from the chosen sources ("Only our files") with the rules of the company
  always on (phase 3, d25 and d26). It never uses the app (no tools, no reports, no data of the company beyond those
  sources) and never uses memory. Abuse limits per visitor and per address, a short maximum per message, no files from
  visitors, a notice of privacy, the days the conversations are kept.
- **d22, how the company puts it on its website:** one line to paste (a small script), or a link to a page of its own
  for a company without a website. Its key is public, not a secret, and only works on the websites the company listed.
- **d23, when the AI cannot answer:** "Leave your email and we will write to you": a notice to the company, in the bell
  and by email, and the webhook `customer_chat.message_left`. The company sees the conversations in its AI tab and can
  delete them.
- **Backend:** new: the public door with the key of the company, the visitor sessions, the limits, the conversations of
  the company, the script served by the web.

## 6. Docs (d24)

Every step updates the docs: English is the master, Spanish its mirror. Each guide is short and clear, with examples
and without names of people (roles instead: "the owner of a restaurant", "a waiter"); real SaaS products are named as
examples. Each guide has: what it is, with an example; "Which one do I choose?"; step by step; what each role sees.

- **Who decides what** (new): the four levels of section 2, the inventory of switches and one full example (webhooks
  from the configuration to the company).
- **Who is who** (extends the backend guide `SAAS-MODELS`): every role with what it can do and what it should do:
  super admin, owner of a company, admin, member, owner of an agency, the people of a client, and the customer of your
  customer, who has no account. With the kinds of SaaS:

  | Kind | Who pays and who uses it | Real examples | Shape in Tenshi |
  | ---- | ------------------------ | ------------- | --------------- |
  | B2C | One person pays and uses it | Spotify, Duolingo, Canva for one person | `personal` |
  | B2B | A company pays; its team uses it | Slack, Notion, HubSpot | `team` |
  | B2B for agencies | An agency pays and serves its clients | GoHighLevel | `agency` |
  | B2B2C | A company pays; its own customers use a part | Shopify, Intercom, Calendly | `team` with the chat for customers, webhooks |

- New guides: webhooks, memory, the chat for customers; pages for files, imports, tasks, email, logs and MCP.
- The pending item of step 1b: the example names of the docs of the API (people's names and invented companies) become
  roles.

## 7. Tests

- Each switch off: hidden (menu, search of screens, buttons) and closed (the route and the backend answer 404).
- **Isolation between companies, required:** webhooks, memory, the chat for customers, files, imports, tasks, logs and
  MCP tokens never show or send anything of another company.
- End to end per step, accessibility (axe), the 5 languages, phones.

## 8. Decisions

- **d1, four levels decide** (the project, the super admin, a company, a person); each only narrows the one above; off
  in the project shows nowhere (2026-12-19, confirmed on 2026-12-20: "it is perfect", with its docs).
- **d2, an inventory of every switch, with a test each** (2026-12-19).
- **d3, the menu in groups** that fold; technical things together in Integrations (2026-12-20).
- **d4, the rules of every screen** of the phase (4.2) (2026-12-19).
- **d5, no Files menu entry for people:** the upload tray where they upload (proposal).
- **d6, imports start from the list they fill** (proposal).
- **d7, My tasks for each person; every task for the super admin** (proposal).
- **d8, webhooks belong in the framework** (2026-12-20: "if it is needed, do it", switchable and configurable, open to
  any system, not only Slack).
- **d9 to d12, webhooks:** of the company, a catalog of events plus the events of the SaaS itself, on and off by level,
  the screens (proposal).
- **d13, email:** the provider check, announcements with preview, which notices reach each person by email (proposal).
- **d14, logs, cache and feature flags:** in words; flags read only (proposal).
- **d15, MCP:** connect your AI (each person, their own permissions), AI tools (super admin) (proposal).
- **d16 to d19, memory:** independent of the model, never shared, three modes (`explicit` by default), switches of the
  company and the person (2026-12-19: "if it is not too complex"; 2026-12-20: asked whether it depends on the model).
- **d20 to d23, the chat for the customers of your customer:** off by default, safe by default, a line to paste, a
  message for the company when the AI cannot answer (2026-12-20: "the customer of your customer", for the docs and to
  explain it).
- **d24, the docs:** clear, with examples, roles instead of names, real SaaS as examples, B2B, B2C and B2B2C
  (2026-12-20).
- **d25, one currency for the whole project** (`PAYMENTS.CURRENCY` of the backend, `billing.currency` of the
  capabilities, `USD` by default): plan prices, packs of credits and amount coupons are in it. The forms say it in words
  ("In US dollars, the currency of the whole project") and nobody chooses another one; the actions send the one of the
  capabilities; a customer whose card is in another currency pays the same and their bank converts it (2026-12-22:
  "always in dollars, and the conversion is done by each company").

## 9. Status notes

- 2026-12-20: the spec written and approved by the owner; step 1 started.
- 2026-12-22: d25, one currency for the whole project: the currency pickers of the pack and of the amount coupon are
  gone; the hints and the (i) of the price, the pack and the coupon say the currency in words.
