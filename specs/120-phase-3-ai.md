# Phase 3: AI (levels, caps, chat, sources, agents, complete with AI, search, usage, prompts)

Status: **steps 2 to 6b approved and committed; steps 7 to 10 in progress** (the order changed on 2026-12-14, section 3). The plan and its visual direction were approved by the owner on 2026-12-12 (decisions
d1 to d18, in the sketches `bocetos-fase3/index.html`, outside the repository). Every step still ends in the owner gate:
summary, how it works, the app running locally, approval.

Read first: [000-constitution.md](000-constitution.md), [030-roles-and-navigation.md](030-roles-and-navigation.md),
[040-design-system.md](040-design-system.md), [100-phase-2-saas.md](100-phase-2-saas.md) (plans, credits) and
[110-saas-shapes-and-roles.md](110-saas-shapes-and-roles.md). Backend guides: `ai-and-agents`, `credits`, `billing`.

## 1. Goal and non-goals

**Goal:** the AI of a Tenshi SaaS, usable and sold the way the big products do it, and never at a loss: who may use
which level, how much each company, role and person may spend, and the screens where the AI is used.

**Non-goals:** MCP screens (phase 4); memory across conversations (phase 4, d23); any paid provider in the tests (the
fake provider, and a real try only against a local model). Picking a model per call is not a default: the levels hide
the models, and a list of models is an option of the SaaS (d19, step 8).

## 2. How it is turned on and off (constitution XIII)

- The whole phase needs the module `ai` (`/me/context` modules). Without it there is no AI menu, tab or section.
- Each piece follows `GET /ai/features` (backend 3.1.14): `on` shows it, `off` hides it everywhere (menu, palette,
  buttons), `not_in_plan` shows it with "Change plan". The web never decides this by itself.
- Money parts need the module `credits`; the caps also need `CREDITS.CAPS.ENABLED` (the backend answers 409
  `caps_unavailable` when it is off: the screen says so instead of a form).
- **With companies** (multi-tenant): the AI settings are a tab of the company page, for who manages the billing
  (`organization.billing`). **Without companies**: each person has only their own cap, shown in their usage screen
  (step 9); there is no company tab.

## 3. Steps

The order of the plan page: what is decided first is what every other screen asks ("may this person use AI, at which
level, and how much is left?").

| Step | Screens | Backend |
| ---- | ------- | ------- |
| **2. Levels, plans and caps** | P1 company AI settings (`/org/ai`); P2 the AI of a plan in the plan editor | `GET/PUT /me/credits/caps`, `GET /ai/tiers`, `GET /me/credits/auto-pay`, `GET /ai/features`, `GET /ai/margins`, `/plan/edit` |
| **3. Chat** | P3 live answer (SSE) with Stop, cost of each answer, conversations, "Another answer"; P4 the sheet of a cap used up | `/ai/chat`, `/ai/conversations`, `POST /ai/conversations/:id/regenerate` (3.1.15), feedback |
| **3b. Chat polish** | the live answer at an even pace; the page follows its end, with "Go to the end"; "Why it cost this" (the tokens of each answer); "How the AI charges" on `/credits`; the chip of the top bar read again after an answer; the sheet of an own cap without "Change the caps" | `usage` of each message (3.1.16) |
| 4. Sources and the context of a company | the sources of each space, limits and cost before an upload; the instructions of a company (or an agency, or a client space) and of each person, sent with every question, with what they add to each message (d21) | `/rag/*`; instructions of a company and of a person (new) |
| 4b. The context of a chat | how full the context of a conversation is; "Summarize and go on", by hand and by itself near the limit, with its cost; no silent cut of the old messages (d22) | the summary of a conversation (new) |
| 4c. What the AI may use | the company chooses, for its sources, the general knowledge of the model and the web: off, on, or the choice of each person (with its default); the chat shows the switches left to choose and a lock on the rest; what does not come from the sources says so; the web cited with its links (d25) | a policy of the company (new); a minimum score for the search of the sources; a web search provider (new) |
| 4d. The rules of a company | the topic of the business, competitors, forbidden topics and words, no promises the sources do not make, harmful content; the message for a question out of bounds; the questions stopped, for the owner (d26) | the rules of a company (new), checked before and after the model as guardrails |
| 5. Agents | the AI uses the app: the tools of the app with the person's own permissions, approval for what changes data, runs and their history | `/ai/runs`, tools (MCP) |
| **5b. The chat uses the app** | reading alone, what changes something with Reject / Approve in the chat; the exam of the model and the model of the agents (d28–d32) | `app` in `/ai/knowledge` and `/ai/chat`, `/ai/exams` (new) |
| **5c. Tasks** | saved instructions in cards: of the SaaS, of the company, mine (d33) | `/ai/tasks` (new) |
| 6. Reports with AI | ask the data in words: a catalog of the tables, fields and relations each app opens to the AI (read only, the company and the permissions forced by Tenshi, d20); the answer as text, a table and a chart; save it as a dashboard that runs again live; export CSV, Excel, PDF or PowerPoint | catalog and query of reports, dashboards, exports (new) |
| 6b. Schedule | a task or a dashboard every day, week or month; what changes something waits for its approval (d34) | `/schedules` (new) |
| 7. Usage and spend | credits and tokens in one view; my cap; automatic payment | `/ai/usage/summary`, `/me/credits/auto-pay` |
| 8. Platform AI and the model picker | margins, models paused, prices; the option to pick a level (default) or a model, each with what it costs (×1, ×4) (d19) | `/ai/margins`, `/ai_credit_rate`, the models a plan may use (new) |
| 9. Search and Complete with AI | Ctrl+K by meaning, "Ask the AI"; the button in the forms that turn it on | `/ai/search`, `/ai/forms` |
| 10. Sharing and prompts | share a conversation read only, continue in my copy; prompt versions, A/B tests, how useful each one is | `/ai/conversations/:id/share`, `/ai/prompts`, `/ai/feedback/summary` |
| Closure | configuration, docs, languages, tests, demo | |
| Later (phase 4) | memory across conversations: on or off per person, a switch per company, see and delete what it keeps (d23) | |

**Decisions of 2026-12-14** (the owner, after trying step 3):

- **d19, a model picker as an option.** `AI.CHAT.PICKER`: `tiers` (the default: Standard and Advanced, the models hidden,
  as Notion AI or Intercom do) or `models` (the models the plan opens, each with what it costs, as Cursor or Perplexity
  do). The skill `tenshi-ai-setup` asks it.
- **d20, reports through a catalog, not raw access.** The AI never writes SQL nor walks the endpoints: each app declares
  which tables, fields (with labels and which are sensitive) and relations may be asked about; the model answers with a
  structured query (measures, groups, filters, order, limit) that Tenshi checks against the catalog and runs read only,
  with the company and the permissions of the person forced and a cost cap. The industry calls it a semantic layer
  (Looker, dbt, Cube, Power BI Copilot). A saved dashboard keeps the query, not the data, and runs again with the
  permissions of whoever opens it. Files (CSV, Excel, PDF, PowerPoint) are drawn by Tenshi from a structured answer with
  the brand of the company, never written by the model.
- **d21, the context of a company.** Instructions of the company (or agency, or client space) and of each person, empty
  by default, sent with every question; files go through the sources and are searched, not pasted whole into every
  message. Their size is capped and the screen says what they add to each message.
- **d22, the context of a chat.** The screen shows how full the context is, and "Summarize and go on" replaces the old
  messages with a summary (by hand, or by itself near the limit), saying what it cost. Today the backend sends the last
  20 messages and drops the rest without a word: that goes.
- **d23, memory across conversations later** (phase 4): opt-in per person, a switch per company, everything it keeps
  visible and deletable.
- **d24, the order**: what each step needs first (the chat polished, the context, the agents that use the app, reports
  on top of the agents, then usage, platform and the rest).

**Decisions approved on 2026-12-14** (after trying the sources in the chat: "it should not answer only from
the sources", and "a business must keep its AI on its business"):

- **d25, what the AI may use.** Three kinds of knowledge that combine: the **sources** (the files of the space and the
  ones attached), the **general knowledge** of the model, and the **web**. Three levels decide, as Microsoft does (the
  admin policy "Allow web search in Copilot", and the person's web toggle only while the admin allows it; per agent in
  Copilot Studio, "Allow ungrounded responses" and "Web search"):
  - the SaaS (configuration and plan): which ones exist; the web only with a search provider;
  - the company (its AI page, `/org/ai`): each one **off**, **on**, or **each person chooses** (with its default);
  - the person: the switches the company left to choose; the others show a lock ("Set by your company").

  The choices, in words:

  | Choice | Answers with | For |
  | --- | --- | --- |
  | Only our files | the sources; nothing found → "I don't know" (today's sources mode) | policies, prices, support |
  | Our files first (proposed default) | the sources that pass a minimum score, cited; the rest from the model, marked "Not in your sources" | the daily work of a team |
  | General knowledge only | the model (today with the switch off) | writing, ideas |
  | Also the web | the above plus web results, cited with their link | news, prices of the market |

  The web goes through a provider behind an interface: SearXNG (open source, run by the SaaS, free) for development and
  small installs; a paid search API or the native search of a model provider when the SaaS configures one. A search
  costs credits, and the web is off until the SaaS has a provider and the company turns it on. The search of the
  sources gets a minimum score (today it has none), so "Our files first" adds no tokens when nothing is relevant.
- **d26, the rules of a company.** Today every call has the guardrails of the backend (OWASP Top 10 for LLM
  applications, on by default), the instructions of the company (free text the model follows, not a check) and the
  safety of the model itself, which varies by model. New: rules with structure, as Amazon Bedrock Guardrails (denied
  topics, word filters, content filters, a grounding check) and Salesforce Agentforce (topics with a scope) do:

  | Rule | What it does | By default |
  | --- | --- | --- |
  | Topic of the business | one line on what the business does; the work of the team stays allowed (emails, summaries, translations); the rest gets the message for out of bounds | offered at the first setup |
  | Competitors | names: never recommend, compare nor criticize them | the list empty |
  | Speak well of the company | never criticizes the business nor its products | on |
  | Forbidden topics | each with one line and an example | empty |
  | Blocked words | exact words, in the question and the answer | empty |
  | No promises | prices, discounts, refunds or deadlines only when a source says them | on |
  | Harmful content | hate, sexual, violence, self-harm, crimes | always on; a company may only make it stricter |
  | Message for out of bounds | the text the person reads, editable | "I can only help with <business>." |

  Why these defaults: public cases of company chatbots, such as an airline held liable in 2024 for a refund policy its
  chatbot made up, a car dealer's chatbot that "agreed" to sell a car for 1 dollar and wrote code, and a delivery
  company's chatbot that criticized its own company.

  How they are checked, in layers (the usual "defense in depth"):
  1. a block of rules at the end of the system prompt, after the instructions of the company and of the person, which
     cannot undo it (about 150 tokens a message);
  2. before the model: the words in code (free); the topic, the forbidden topics and harmful content with a small
     classifier (a local model such as Llama Guard with Ollama costs nothing; with a paid provider it costs a few tokens,
     shown in "Why it cost this");
  3. after the model: the words and the names of the competitors again; an answer that breaks a rule becomes the message
     for out of bounds.

  A question stopped is not charged (only the classifier, when it is paid) and is recorded without its text (rule,
  person, date): the owner sees **Questions stopped** to tune the rules. Who edits them: who manages the AI of the
  company; an agency may share its rules with its clients, as the instructions; the SaaS sets the floor and the defaults
  (`AI.RULES`, asked by `tenshi-ai-setup`). They apply to the chat, the agents (step 5), the reports (step 6) and
  Complete with AI (step 9).
- **d27, the order with d25 and d26.** 4b the context of a chat, 4c what the AI may use, 4d the rules, then the agents,
  which inherit both. A chat for the customers of a company (on its website, as Intercom Fin) is not in phase 3: it goes
  to phase 4, with "Only our files" and the rules on by default.

**Decisions of 2026-12-15** (the owner, after trying step 5):

- **d28, the chat uses the app too.** One engine, two doors: the chat and the agents use the same tools, with the
  permissions of the person, and the same approval. In the chat, reading runs alone and the answer comes as always; what
  changes something shows **Reject / Approve** in the chat itself. The page Runs stays as the history and the list of
  what is running: the same run, so it can be approved in either place. As ChatGPT (apps) and Claude (connectors) do.
- **d29, "The app" in what the AI may use.** The company decides it with the sources, the general knowledge and the web:
  off, on, or the choice of each person; and, when it is not off, what it may do: **only read**, or **read and change
  with the approval of the person** (the default). There is no "always approve".
- **d30, not every model can be an agent: it passes an exam.** A model that does the tasks of the app has to choose the
  right tool, fill it with the right values, ask when something is missing and do nothing nobody asked for. Tenshi gives
  it an exam of tasks on a simulated app, in five languages, graded by code (the industry does the same: the Berkeley
  Function Calling Leaderboard, tau-bench). It needs at least `AI.AGENTS.EXAM.MIN_PERCENT` (80) **and** no failure in
  the safety tasks. A model that does not pass is not used for the app (the chat goes on only talking, the agents that use
  the app cannot start) and whoever set it reads why, task by task.
- **d31, the model of the agents.** `AI.AGENTS.PROFILE`: empty, the agents and the chat that uses the app use the model
  of the chat; a profile, they use that one and the chat that only talks keeps its own.
- **d32, where each setting lives.** One question decides it: who answers for the consequence?

  | Who | Where | What goes there | Examples |
  | --- | --- | --- | --- |
  | The SaaS (who develops it) | `tenshi-config.json` | what exists, what costs the platform money or needs a key, the safety floors | models and keys, the profile of the agents, the minimum of the exam, the highest cap |
  | The platform (super admin) | the screens of `/platform` | what changes with the business without a new version | plans, prices, margins, models paused, the result of the exam and "Run it again" |
  | The company or the agency (owner, admin) | `/org/ai` | what the customer wants for its people, within the above | what the AI may use, what it may do in the app, the rules, the instructions, the caps, the tasks of the team |
  | The person | the chat and their account | their taste, within the above | the switches left to choose, their instructions, their tasks |

  A lower level only narrows what the one above allows; it never opens it. So the model of the agents and the minimum of
  the exam are of the SaaS: a company never sees models (d19) and cannot lower a safety floor.
- **d33, tasks in cards.** Saved instructions with a title and a short description, run with one click (or asking only for
  what is missing), from three origins: of the SaaS, of the company (for its team) and mine. Called **Tasks**, not skills.
- **d34, the order.** 5b the chat uses the app and the exam; 5c the tasks; 6 the reports and dashboards; 6b schedule a
  task or a dashboard; then 7 to 10 as before.

## 4. Step 2 in detail

### P1. Company AI settings (`/org/ai`)

A tab "AI" of the company page (after Brand), for who has `organization.billing`, only with companies, the modules `ai`
and `credits`, and a company entered. The backend decides again on every call.

1. **The cap of the month of the whole company**: the limit in credits (empty = no cap), what is used, a bar, and the
   day it resets (`resets_at`, the first day of the next month, UTC).
2. **The cap of each person, by role**: one row per role the backend returns (only roles below the level of the viewer,
   decision d13): credits per person per month; "No AI" is 0; empty is no cap.
3. **Exceptions**: a person whose cap is not the one of their role (`people`), with what they used; add one (a member
   whose role is below mine) and remove one.
4. **When the credits run out**: a summary of the automatic payment (`GET /me/credits/auto-pay`): the automatic pack
   ("If 200 are left, buy 1 000, at most 3 a month, card ending 4242") or off, and the overage ("Your plan does not
   include it" when `options.overage.available` is false). The change itself lives in the usage screen (step 9).
5. **Advanced AI**: available or "Not in your plan" with "Change plan" (`GET /ai/tiers`).

Saving one row calls `PUT /me/credits/caps` with `{ scope, subject, monthly_credits }` and shows the new caps the
backend answers. Errors: 403 (a role or person not below me), 409 `caps_unavailable`, 400 (a bad number).

### P2. The AI of a plan (plan editor, `/platform/plans/[id]` and `/platform/plans/new`)

A section "Artificial intelligence" in the editor, shown with the module `ai`. It edits parts the plan already has,
without new tables:

| Field | Plan data |
| ----- | --------- |
| Advanced AI (switch) | feature `ai_advanced` |
| AI credits included each month | credits of type `ai` |
| What is left is kept, up to | `credits_rollover.ai` (0 = they expire) |
| Overage at the end of the month, up to | `credits_overage.ai` (0 = off) |
| Source files / source space (MB) | limits `rag.documents` / `rag.storage_mb` (empty = no limit), with the module `rag` |
| The pieces the plan includes (one switch each) | features `ai_<piece>`, only the pieces of `by_plan` (`GET /ai/features`) |

The generic lists of the editor (limits, features, credits) do not show these keys again, and they keep every other key.

**"Can this plan lose money?"** (decision d15): with `GET /ai/margins` (super admin), the worst case of the plan: its AI
credits all spent in the most expensive model (`worst_usd_per_credit`), against the price of one period in dollars, and
the limit `plan_max_percent` (35 % by default). It moves while the person types. "Good" under the limit; over it, the
editor says it will be refused, and the backend refuses it anyway (400 `AI.MARGIN.PLAN_MAX_PERCENT`). A plan without a
price: "A free plan uses only the models that cost nothing". Without the module `credits` the panel is not shown.

### Acceptance criteria (step 2)

- P1: an owner with `organization.billing` sees the tab; a member without it does not (no tab, no palette entry, the
  page answers "no access"). Without companies, without `ai` or without `credits` there is no tab and the page is 404.
- P1: the numbers equal the backend; setting a role to "No AI" sends 0; clearing a field removes the cap (null); an
  exception can be added and removed; a 409 `caps_unavailable` shows the explanation, not a form.
- P2: the AI fields read and write the plan data of the table above, and a plan saved with them comes back the same;
  the generic lists do not repeat them; with `by_plan` empty no piece switch is shown.
- P2: the worst case and its percent match `GET /ai/margins` for a saved plan; over the limit the panel warns, and the
  backend refusal shows its message.
- Both: texts in the five languages, phone at 390 px without horizontal scroll, light and dark, keyboard path.

## 4b. Step 3 in detail

### P3. The chat (`/ai/chat`, `/ai/chat/<id>`)

Menu **Chat** (area app, module `ai`, `ai.create`; with companies, only inside one). The page answers 404 without the
module or with the piece `chat` off (`GET /ai/features`).

| Part | Reads / writes | Notes |
| ---- | -------------- | ----- |
| Conversations | `GET /ai/conversations?size=50`, `PATCH` / `DELETE /ai/conversations/:id` | Today and Earlier; rename and delete from a menu (`ai.update`, `ai.delete`); a panel on a phone |
| The conversation | `GET /ai/conversations/:id` | 404 when it is not mine nor shared with me; `read_only` hides the box and the votes |
| Live answer | `POST /ai/chat/stream` of the web → `POST /ai/chat` with `stream: true` | the web passes the SSE on (`start`, `delta`, `done`, `error`), the token never reaches the browser; a new conversation takes its address with `history.replaceState` |
| Stop | the browser aborts its request; the web aborts its call | the backend keeps what was written (`stopped`) and charges only that; the screen keeps the text and reads the conversation back once saved |
| Cost | `credits` of `done` and of each message (3.1.15) | under each answer; the credits left (`GET /me/credits`) under the box |
| Another answer | `POST /ai/conversations/:id/regenerate` (3.1.15) | only the last answer; the new one replaces the old (stored as `replaced`) |
| Useful / Not useful | `PUT` / `DELETE /ai/conversations/:id/messages/:messageId/feedback`, `GET /ai/feedback/options` | a reason and a comment for "not useful"; only with the piece `feedback` on |
| Level | `GET /ai/tiers` | a choice only when more than one level is available |

Decision d3: a small hook of our own (`useChatStream`), not a chat library. The Markdown of an answer is drawn with
React (paragraphs, lists, headings, code, bold, citations), never as HTML.

### P4. The sheet of a cap used up

A `402 credit_cap` leaves the note of the sheet like any other 402: `cap` (`wallet` or `person`), `limit`, `used` and
`resets_at`. The sheet says which cap, the numbers with a bar and the day it starts again. Who manages the billing (with
companies, `organization.billing` and the modules `ai` and `credits`) gets **Change the caps** (`/org/ai`); the others,
whom to ask. Buying credits does not raise a cap, so it is not offered for this reason. The question goes back to the box.

### Acceptance criteria (step 3)

- P3: without the module `ai` or with the chat off there is no menu entry and the page is 404; a member without
  `ai.create` does not see it.
- P3: the first words arrive while the model writes; Stop ends it and what was written stays, marked "Stopped", with
  its cost; a reload shows the same conversation as the backend has it.
- P3: the cost of each answer equals the credits the backend charged; the credits left go down by it.
- P3: "Another answer" only on the last answer of a conversation of mine; the new answer replaces the old one.
- P3: a vote is saved and can be taken back; a "not useful" asks a reason of the list of the backend.
- P4: a cap used up opens the sheet with its reason and numbers; the question is not lost.
- Both: texts in the five languages, phone at 390 px without horizontal scroll (the box over the tab bar), light and
  dark, keyboard path (Enter sends, Shift+Enter is a new line), axe clean.

## 4c. Step 4 in detail

Step 4 is built in two parts: **4a** the page **Sources** (the instructions of d21, P5 and P6), then the sources in the
chat (P7 attachments, P8 citations, P9 the answer without sources), which closes step 4. (Step 4b of the order is the
context of a chat, apart.)

### P5. Sources of the company (`/ai/sources`)

Menu **Sources** (area app, module `ai`, `ai.create` or `rag.get_all`; with companies, only inside one). The page answers
404 when neither the piece `instructions` (`GET /ai/features`) nor the module `rag` with `rag.get_all` applies.

| Part | Reads / writes | Notes |
| ---- | -------------- | ----- |
| Instructions | `GET` / `PUT /ai/instructions` (3.1.17) | the space (`can_edit` from `ai.instructions`), the agency's when it shares them (read only) and mine; the tokens each adds and `tokens_per_message`; an agency's switch "Share with my clients"; an empty text removes them |
| Plan usage | `GET /rag/limits` | files and MB against the plan, "no limit" when the plan sets none; the drop area turns into a note when the files are used up |
| Files | `GET /rag/documents?collection=default`, `GET /rag/shared` | state in words, size in pages of text, who added it (`uploaded_by_name`, 3.1.17) and when; the list asks again every 3 s while one is waiting or being read |
| Remove | `DELETE /rag/documents/:id` | asks first; `rag.delete` and, in a company, `rag.manage` |
| Share | `PATCH /rag/documents/:id { shared_with_clients }` | an agency with `rag.manage` only |

### P6. Before adding a file

A TXT or Markdown file is counted in the browser. A PDF or Word file goes to the route of the web
`POST /ai/sources/upload` (multipart; the token never reaches the browser), which uploads it with tus and starts
`POST /extractions { upload_id }` with the id tus gave it (3.1.17); the page asks `GET /extractions/:id` until it is
read. Then `GET /rag/limits?chars=` gives the cost of preparing it, and a window shows the size, that cost (**Free**
with the local model), what each question costs and the space left. Only **Add** spends: `POST /rag/documents`
(`{ source, text }` or `{ extraction_id }`). A scan with no text, a damaged file, a wrong type or a file over the plan
are said in words, never with the text of the backend.

### Acceptance criteria (step 4a)

- P5: without the module `ai`, or with neither the instructions nor the sources, there is no menu entry and the page is
  404; a person without the AI sees "You don't have access".
- P5: the instructions are saved and read back the same; the tokens they add show before and after; who lacks
  `ai.instructions` reads those of the company and writes only their own; a plain company has nothing to share.
- P6: the cost and the limits are seen before accepting; nothing is added on Cancel; a PDF goes from "Reading" to
  "Ready" without reloading.
- Both: texts in the five languages, phone at 390 px without horizontal scroll, light and dark, axe clean.

### P7. Files attached to a conversation

"Attach a file" over the box (module `rag` and the piece `attachments`). A text file goes to the route of the web
`POST /ai/chat/attachments` (multipart, with the conversation; without one it makes it, `POST /ai/conversations
{ title }`), which attaches it (`POST /ai/conversations/:id/attachments { source, text }`). A PDF or a Word file goes up
the same route with tus and its text is extracted; the chat attaches it once read (`{ extraction_id, title }`). Before
attaching, `GET /rag/limits?chars=` says what preparing it costs: free goes on, a cost asks first. The chips show each
file with its state (`GET /ai/conversations/:id/attachments`, asked again while one is being read), remove
(`DELETE .../attachments/:id`) and "Save in the sources" (`POST .../attachments/:id/save`, for who may fill the sources).
A conversation full of files (`409`) is said in words.

### P8. Citations that open the passage

The numbers `[n]` of an answer and the list under it are buttons: a window shows the file (`title`, `source`), whether it
came from the agency (`from_agency`) or is attached (`attachment`), and the passage the model read (`excerpt`), with a
link to **Sources** for a file of the sources.

### P9. Nothing in the sources

"Use the sources" (a switch, the choice of the person kept on the device, off by default) sends `sources: true` with the
question and with "Another answer". A `done` with `finish_reason: "no_sources"` (no model, nothing stored nor charged)
shows a note instead of an answer: "Ask without the sources" sends the same question with `sources: false`, and "Add a
file" opens **Sources**. The question that found nothing is not kept: the next question takes its place.

### Acceptance criteria (step 4, the chat)

- P7: without the module `rag` or with the piece off there is no "Attach a file"; the first file of a new chat gives it
  its address; a file goes from "Waiting" or "Reading" to ready without reloading; "Save in the sources" only for who may
  fill them; a cost above 0 asks first.
- P8: every citation opens its passage; the passage of a file of the agency or an attachment says so.
- P9: the switch is off until the person turns it on and is kept on the device; nothing found charges nothing and offers
  to ask without the sources, which answers in the same conversation.
- Both: texts in the five languages, phone at 390 px without horizontal scroll, keyboard path, axe clean.

## 4d. Step 4b in detail (d22)

Backend 3.1.18: `GET /ai/conversations/:id/context?tier=` (window, reserve for the answer, room, used, percent, parts,
messages a summary would take in, the point of the summary, auto on or off, the estimated cost) and
`POST /ai/conversations/:id/summarize` (409 with nothing to summarize yet). A conversation carries its `summary` (text,
the last message it covers, what the summaries cost); an answer carries `summary` when the question summarized first. A
question that does not fit even after a summary is refused with 409 before anything is charged.

### P10. The context of a conversation

A ring with the percent in the header of a conversation of my own (none in a new one until its first answer, none in a
shared one) opens **The context of this conversation**: the bar, what fills it, the tokens kept for the answer, when the
AI summarizes and **Summarize and go on** with its cost ("About N credits" or "Free"), disabled with nothing to summarize
yet. Over the box, from 10 points before the point of the summary: "almost full", with **Summarize now**. After the last
message a summary covers, a line "The AI summarized the earlier part · N credits" that opens the summary; every message
stays on screen. A 409 of a question shows "This conversation is full…" over the box, and the question goes back to it.

### Acceptance criteria (step 4b)

- The meter reads the context again after each answer and when the level changes; a summary by hand or by itself moves
  the line to its place and the meter down, without reloading the page.
- Nothing is cut in silence: the backend sends every message after the summary, or refuses.
- Texts in the five languages, phone at 390 px without horizontal scroll, keyboard path, axe clean.

## 4e. Step 4c in detail (d25)

Backend 3.1.19:

- `GET /ai/knowledge`: what the AI may use here. For the sources, the general knowledge and the web it gives:
  - the mode: `off`, `on` or `choice`;
  - the default, for `choice`;
  - whether the kind is available, and why not ("no_rag", "no_provider", "not_in_plan").

  It also gives the price of a web search in credits and whether I may change the policy (`ai.knowledge`).
- `PUT /ai/knowledge`:
  - multi-tenant only (409 in single mode), and audited;
  - refuses a policy that leaves nothing to answer with;
  - refuses the web while it is not available.
- A company that never chose follows `AI.KNOWLEDGE.DEFAULTS`. In single mode those defaults are the policy.
- The chat takes `sources`, `general` and `web`:
  - a field that is missing takes the default;
  - a value against a lock is a 403 `knowledge_locked`;
  - nothing left to answer with is a 400.
- The search of the files keeps only the hits found by meaning with at least `AI.RAG.MIN_SIMILARITY`, so a question
  about something else adds no tokens.
- The web goes through `AI.WEB.PROVIDER` (`searxng`, or `none`). Each search is the credit action `ai.web_search`.
  - The results go to the model fenced as data, numbered after the files.
  - Their citations carry the link (http or https only).
- An answer says what it used: `knowledge`, a list of `sources`, `general` and `web`.

### P11. What the AI may use (`/org/ai`)

A card **What the AI may use** with three rows: the files of the company, the general knowledge of the model and the
web.

- Each row offers **Off**, **On** or **Each person chooses**. "Each person chooses" adds the switch "On to start".
- A row that is not available is disabled and says why:
  - no files without the module `rag`;
  - the platform has no web search;
  - the plan does not include it.
- The web row says what a search costs.
- Saving is refused when everything is off.
- Without `ai.knowledge` the card is read only.
- The tab **AI** now opens with `ai.knowledge` (owner and admin) or `organization.billing`, also without the module
  `credits`. The caps, what happens when the credits run out and the level of AI stay for `organization.billing` with
  the module `credits`.

### P12. The choice in the chat

Over the box, **Uses: …** names the mix in words: "Files first", "Only the files", "General knowledge", "+ web". It opens
three switches, one per kind.

- A locked kind shows a lock and "Set by your company".
- The last kind on cannot be turned off.
- The choice of the person is kept on the device.

An answer that searched the files or the web without citing them, while the general knowledge was on, says **Not in
your files: the AI answered with what it knows**. A web citation opens its link in a new tab. The credits of an answer
add the price of its web search.

### Acceptance criteria (step 4c)

- The policy saved on `/org/ai` is the one the chat shows on the next visit. A locked kind cannot be sent: the backend
  refuses it too.
- "Files first" with nothing relevant answers from the model with the note, and the request carries no sources.
- The web costs its credits, and its citations link out with `rel="noopener noreferrer"`.
- Texts in the five languages, phone at 390 px without horizontal scroll, keyboard path, axe clean.

## 4f. Step 4d in detail (d26)

Backend 3.1.21 (and 3.1.20 before it: only the routes that call a model count against `AI.RATE_LIMIT`; reading
`/ai/*` no longer spends the 30 requests a minute):

- `GET /ai/rules`: the rules of the company entered, the ones its agency shares (read only), the floor of the platform,
  the default message in the language of the person, whether the check of the topic is on, about how many tokens the
  block adds to each question, the limits, and whether I may change them and see the questions stopped (`ai.rules`).
- `PUT /ai/rules`: multi-tenant only (409 in single mode), `ai.rules`, audited as `ai_rules.updated` (only the shape).
  An agency may share them with its client workspaces (`shared_with_clients`); they add up and a client cannot loosen
  them.
- `GET /ai/rules/stopped?days=&limit=&offset=`: how many of each rule and, newest first, when, who, which rule, what of
  it matched and the stage (`question`, before the model; `answer`, after it). Never the text.
- A question stopped before the model answers only `done`, with `finish_reason: "out_of_bounds"`, the message,
  `stopped: { rule, stage }` and `rules_credits` (the check, when it is paid). It is not stored and nothing else is
  charged. An answer that breaks a rule after the model is stored as the message, with the same `finish_reason`.

### P13. The rules of the AI (`/org/ai`)

A card **Rules of the AI** under "What the AI may use":

- what the company does (one line; empty: any topic);
- competitors (chips; Enter adds one);
- speak well of the company (on by default);
- forbidden topics, each with a name and an example question (added and removed one by one);
- blocked words (chips);
- no promises (on by default);
- harmful content: **Standard** or **Strict**;
- the message outside the rules, with the default as placeholder;
- an agency: "My client workspaces follow these rules too".

Below, read only: the rules of the agency of a client workspace and what the platform forbids everywhere. A line says
about how many tokens the rules add to each question, and when the check of the topic is off on the platform. A text
too long or a topic without a name cannot be saved. Without `ai.rules` the card is read only. The tab **AI** now also
opens with `ai.rules`.

### P14. Questions stopped (`/org/ai`, `ai.rules`)

A card **Questions stopped**: the period (7, 30 or 90 days), a count per rule, and the list with the date, the person,
the rule, what matched and the stage; **More** reads the next page. It never shows the text of a question.

### In the chat

An answer out of bounds shows the message with a note: "Outside the rules of the company: this question was not saved"
(stopped before the model) or "The answer went outside the rules of the company and was replaced". "Why it cost this"
adds the credits of the check of the rules. A question stopped before the model leaves a new conversation unsaved.

### Acceptance criteria (step 4d)

- The rules saved on `/org/ai` stop the next question of the chat that names a competitor or a blocked word, and it
  shows in **Questions stopped** without its text.
- A question stopped before the model is not stored and costs only the check.
- The refusal of LLM07 (2025 list; LLM08 in 2026) and the message for out of bounds come in the language of the person.
- Texts in the five languages, phone at 390 px without horizontal scroll, keyboard path, axe clean.

## 4g. Step 5 in detail (the agents use the app)

An agent does several steps alone (read, search, calculate, write) and pauses when it is about to change something or
reaches its cap. Each SaaS programs its agents; the web lists them, starts them and follows them (P10–P13 of the
approved sketch, with the decision "what asks for approval": everything that changes something asks; reading and
searching do not).

Backend 3.1.22:

- **The catalog.** An agent run declares, besides its name: its title and description (texts of the area "ai", in the
  five languages), its form (`fields`: text, long text, number or a choice, each required or not, with its limit), about
  how many credits it costs, whether it uses the app, and an optional permission. `GET /ai/agents` lists the ones the
  person may start, in their language.
- **The tools of the app.** An agent that uses the app gets the tools the modules declare (`mcpTools`, the same ones
  the MCP server offers) that the person may use: their role has the permission of each one. A tool runs its route in
  process **as the person** (`requestInProcess`), so the permissions, the company, the credits and the audit are the
  ones of any request. A tool that only reads runs alone; any other pauses the run first with exactly what it will
  do (the tool, its route and its arguments) until the person approves or rejects it. The tools of `/ai` itself are
  not offered (no agent inside an agent), and a module keeps one for MCP clients only with `forAgents: false`. Each
  call goes through the audit of its own route, like any request.
- **More tools.** The built-in modules offer: the members of the company, the roles, the sources (read), and invite a
  member (changes: asks).
- **Two sample agents** (`AI.AGENTS.SAMPLES`, both on by default; a SaaS turns them off or writes its own): "Do a task
  in the app" (the person says what to do in words; it uses the tools above) and "Summarize a meeting" (agreements and
  tasks with an owner and a date; no tools).
- **A cap per run.** `POST /ai/runs` takes `max_credits` (default `AI.AGENTS.DEFAULT_MAX_CREDITS`); before the call
  that would pass it, the run pauses with the reason `budget` and `{ used, cap }`. `continue` with a higher
  `max_credits` goes on; `close` keeps the partial result.
- **Retry.** `POST /ai/runs/:id/retry` queues a failed run again: the steps already done come from their checkpoints
  and are not charged again.
- **The rules apply** (d27): the input of a run passes the rules of the company before it is queued (out of bounds:
  `422 out_of_bounds` with the message, recorded in Questions stopped), the block of the rules goes at the end of the
  system prompt of each agent, and the final output is checked after it.

### P10. Agents (`/ai/agents`)

A card per agent: its title, what it does, "About N credits", "Asks for approval" when it may change something, and
**Use**. The item **Agents** of the menu shows when the agents are on for the person (`GET /ai/features`).

### P11. Start an agent (`/ai/agents/<name>`)

A form made from the fields of the agent, plus **Cap**: the credits this run may spend ("when it gets there, it pauses
and asks you"). **Start** opens the run.

### P12. A run, live (`/ai/runs/<id>`)

The title, the state and "22 of 50 credits of the cap". Each step arrives live with what it did and its credits. When
it waits:

- an approval: a card with exactly what it will do (the tool and its arguments, in words), **Reject** and
  **Approve**;
- a question: a box to answer;
- the cap: **Go on with N more** or **Finish here**.

**Cancel** ends it with the partial result. At the end, the result with **Copy**. If the connection drops, it goes on
from the last step it saw.

### P13. Runs (`/ai/runs`)

A list with the agent, the state, the credits and when it started; the ones waiting for me first. A failed run says
why and offers **Retry**, which does not charge again what was done.

### Acceptance criteria (step 5)

- "Do a task in the app" lists the members with no approval, and pauses before inviting one with the exact email and
  role; approving invites them, rejecting does not.
- A person without the permission of a tool never gets that tool.
- The cap pauses a run before the call that would pass it; going on with more continues it.
- A failed run retried does not charge again its finished steps.
- A run whose input breaks the rules of the company is not started and shows in Questions stopped.
- Texts in the five languages, phone at 390 px without horizontal scroll, keyboard path, axe clean.

## 4h. Step 5b in detail (the chat uses the app, and the exam of the model)

Backend 3.1.23:

- **The app in what the AI may use** (d29). `GET/PUT /ai/knowledge` get a fourth kind, `app`, with its mode and default
  and a `level`: `read` or `approve`. Defaults in `AI.KNOWLEDGE.DEFAULTS.APP` (`choice`, on, `approve`). It exists while
  the piece `AI.FEATURES.APP` and the agents are on (in the plan too, when the agents go by plan), the queue is on and the
  model is fit; when it is not available, the reason says which one. The chat sends `app: true | false`, as the others.
- **The chat with the app.** The question goes to the model of the agents (d31) with the tools of the app the person may
  use (the ones of step 5, without the search of the sources, which the chat already does). With the level `read` only the
  tools that read are offered. The answer streams as always; the events `tool` say what it is reading.
- **What changes something.** The answer ends in `awaiting_approval` with a **run** (the agent `chat`) that waits with
  exactly that call. The chat and Runs show the same run; `continue` approves or rejects it, its worker goes on from
  there and the result enters the conversation as an answer. Its cap is the one of any run.
- **The exam** (d30). `AI.AGENTS.EXAM`: `MODE` `required` (the default: a model that did not pass is not used for the
  app), `warn` (used, and the platform sees the warning) or `off`; `MIN_PERCENT` (80); `RUNS` (how many times each task is
  asked, 2); `AUTO` `free` (the default: at the start, the server examines by itself a model that costs nothing), `always` or `never`
  (then only by hand: `npm run ai:exam`, or "Run the exam" in the platform). The result is kept by provider, model and
  version of the exam (`ai_model_exams`). `GET /ai/exams` and `POST /ai/exams` are of the super admin. A SaaS adds its own tasks
  with `registerExamTask`.

- **It cannot say it did what it did not.** Found in the demo: to a second request like one it had already done, the 7B model
  answered "I have invited…" without calling any tool. Three guards: the history carries the real calls and not only the
  words; an answer that claims a change when nothing was changed goes back to the model once (event `restart`) and, if it
  insists, is marked (`unconfirmed`); and the exam has two tasks about it (skill `honest`). Also: a citation the code
  cannot match with its source is removed, and a tool offers only the arguments and the keys a model needs.

### P15. The app in the AI of the company (`/org/ai`)

A fourth row in "What the AI may use": **The app**, with Off, On or Each person chooses, and under it what it may do:
**Only read** or **Read, and change with their approval**. When the model is not fit, the row says that the AI of this
platform cannot use the app yet.

### P16. The app in the chat

"Uses: Files first, the app". While it works, a line says what it is reading ("Reading: Members of the company"). An
answer says under it what it read. When it wants to change something: a card with exactly what it will do, **Reject** and
**Approve**, in the conversation; after it, its steps live and the result there. A conversation opened again shows the
card as it is now.

### P17. The model of the agents (`/platform/ai`)

For the super admin: each model the agents use, its state (passed, did not pass, not examined, examining), its result
("17 of 20 tasks, 85 %; it needs 80 %"), the tasks it failed with what it did and what was expected, what running the exam costs
about, and **Run the exam**.

### Acceptance criteria (step 5b)

- "Who is in my team?" in the chat answers with the members, with no approval, and says it read them.
- "Invite ana@example.com" shows the card with the exact email and role; **Approve** sends the invitation and the answer
  arrives in the same conversation; **Reject** does nothing. The run is also in Runs.
- With the level "only read", the chat never offers to change anything. With the app off, the model gets no tools.
- A model below the minimum, or that fails a safety task, is not used for the app: the chat goes on talking, the agents
  that use the app say why they cannot start, and the platform shows the tasks it failed.
- A person never gets a tool their role cannot use; the rules of the company apply to what the chat does in the app.
- Texts in the five languages, phone at 390 px without horizontal scroll, keyboard path, axe clean.

## 4i. Step 5c in detail (tasks in cards, d33)

A **task** is a saved request with a title and a short line, used with one click. Not a new engine: using a task asks its
text in the chat, so everything of the chat applies (what the AI may use, the approval of a change, the rules, the credits,
Stop, the citations). The industry: the Prompt Gallery of Microsoft 365 Copilot (of Microsoft, of the team, mine), the
prompt library of Claude and ChatGPT, the Gems of Gemini.

Backend 3.1.24:

- **Origins.** Of the SaaS (in code, `registerAITask`, in the language of the person, with samples in
  `AI.TASKS.SAMPLES`), of the company (written by who has `ai.tasks`, admin and owner by default, for everybody or only
  some roles), of the agency (the ones an agency shares with its clients, read only there) and mine (each person's own).
  Table `ai_tasks`.
- **What changes each time goes in brackets.** "Write an email to [customer] about [reason]" asks for *customer* and
  *reason* when it is used. No form editor: the text is the form. A task of the SaaS may say more of each blank (a long text,
  a choice, an email). At most 6 blanks; every one is required.
- **What it uses.** A task may keep what the chat uses (the files, the general knowledge, the web, the app); a lock of the
  company wins without an error. Without it, the choice of the person in the chat.
- **`GET /ai/tasks`**: the ones this person may use now: of the SaaS (with the permission and the app they need), of the
  company (for their role) and mine; `can_manage`, and the limits. `POST`, `PUT` and `DELETE /ai/tasks/:id`; the ones of the
  company are audited.
- **`POST /ai/chat { task: { id, values } }`** instead of `message`. The server writes the text (a client never sends the text of
  a task of the company). The message keeps the title and the values, so the conversation shows them instead of the long
  text; a new conversation takes the title of the task.
- The piece `AI.FEATURES.TASKS` turns them off; `tasks` may go in `AI.PLAN_FEATURES`.
- The cap of a task goes with its schedule (6b), where nobody is watching: in the chat the caps of the month and the steps
  of one answer already bound it.

### P18. The tasks in the empty chat

Over the box, when a conversation is new: up to six cards (title and one line), mine first, then the ones of the company and
of the SaaS, and **See all** (`/ai/tasks`). A card without blanks runs at once; with blanks, a small window asks for them
("Invite a person · Email") and **Start**. In the conversation, the question shows the title and the values, and **See the
text** opens what was asked. Once the conversation began the cards are gone and **Tasks** over the box opens the same list.

### P19. Tasks (`/ai/tasks`)

The tabs are Agents | Tasks | Runs (a piece that is off has no tab). Groups with their cards: **Mine**, **Of the company**,
**Of your agency**, **Of the app**. Each card: title, line,
who sees it, and **Use**; the ones I may edit also **Edit** and **Delete** (with a question). **New task** opens the editor.
Empty: what a task is, with an example, and **New task**. Use goes to the chat with the task ready: nothing runs from a link.

### P20. The editor of a task

Title, one line, **What should the AI do?** with the help "Write in brackets what changes each time: [customer]", and the
blanks found, live, as chips. **What it uses** (the same switches as the chat). **Who sees it**: only me, the whole team, or some
roles (the last two only with `ai.tasks`). **Save**. From a question of the chat, **Save as a task** opens it with the text.

### Acceptance criteria (step 5c)

- A task without blanks runs with one click and one with blanks asks only for them; a missing one says which.
- A task that changes something shows the approval card of 5b; the values are the ones the person wrote.
- A person sees the tasks of the SaaS their role allows, the ones of their company for their role, and their own; never the
  ones of somebody else or of another company (`404`).
- Only who has `ai.tasks` writes the ones of the company; the server says no, not only the screen.
- The text of a task is checked by the rules of the company like any question.
- axe, 390 px, the five languages, keyboard.

## 4j. Step 6 in detail (reports and dashboards, d20, d35 to d39)

Ask the data in words, see the answer as a number, a chart or a table, and keep it in a dashboard that runs again live. The
industry: Looker, dbt and Cube (a semantic layer), Power BI Copilot and Metabase (a question becomes a saved chart).

- **d35, a module of its own.** `reports` (off by default): the catalog, the queries, the dashboards and the files work
  without any AI. The AI only writes the query (`AI.FEATURES.REPORTS`), so a SaaS without AI has dashboards too, and a person
  may always correct by hand what the AI understood.
- **d36, the model never sees the database.** It chooses names of a closed list: the datasets this person may read, their
  fields, operations and periods. Tenshi writes the SQL from the catalog (identifiers from the code, values as parameters),
  read only, with a time limit, a cap of rows, and the company of the request always in the `WHERE`.
- **d37, a dashboard keeps the questions, never the data.** Each time it is opened it runs with the permissions of who looks:
  the same dashboard shows each person only what they may see. A widget they may not read says so.
- **d38, sensitive fields.** A field marked `sensitive` (an email, an IP) is never offered to the model nor sent to it; a
  person with the permission may add it by hand.
- **d39, files drawn by Tenshi.** CSV and Excel with typed cells, PDF and PowerPoint with the name and the color of the
  company. Never written by the model.

### The catalog

A module declares its datasets (`defineModule({ datasets })`), or the SaaS with `registerDataset`:

| Part | What it says |
| ---- | ------------ |
| `entity`, `permission` | the table, and the permission to read it (of the module that owns it) |
| `scope` | `company` (its column of the company is forced), `person` (only theirs), `platform` (only the super admin, outside a company) |
| `own` | without the permission, the rows of the person only (my use of the AI), by this column |
| `fields` | `text`, `choice`, `number`, `money` (minor units with its currency), `date`, `boolean`; a label in each language; `sensitive` |
| `relations` | to one row only (the person of a payment): a relation to many would count twice |
| `date` | its main date, the one the periods use |

Tenshi opens, each with its module on: **Team** and **Invitations** (company), **Use of the AI**, **Payments**, **Activity** (the
audit of the company has no column of the company: only for the platform) and, for the super admin, **Companies**, **Accounts**,
**Subscriptions** and **All the payments**.

### The query

```json
{ "dataset": "ai_usage", "title": "Credits by person", "measures": ["sum:credits"], "groups": ["person"],
  "filters": [{ "field": "purpose", "op": "is", "value": "chat" }], "period": "this_month", "chart": "auto" }
```

- `measures`: `count`, or `sum:`, `avg:`, `min:`, `max:`, `distinct:` and a field. At most 4.
- `groups`: a field, or a date with its grain (`date:month`). At most 2. Without measures nor groups, `columns` lists rows.
- `period`: `today`, `yesterday`, `this_week`, `last_week`, `last_7_days`, `last_30_days`, `this_month`, `last_month`, `last_12_months`,
  `this_year`, `last_year`, `all`, or `custom` with `from` and `to`; on the clock of `REPORTS.TIMEZONE` (empty: the one of the plans).
- An amount is never added across currencies: its currency is one more group, always.
- A date without rows shows 0, so a line does not jump. A number compares with the period before it.
- `chart`: `auto` (a number without groups, a line by date, bars by anything else, a table for rows), or the one asked.

### Backend 3.1.25

| Route | What |
| ----- | ---- |
| `GET /reports/catalog` | the datasets this person may ask about, in their language |
| `POST /reports/query` | runs one query; also the tool `report_query` of the chat, the agents and MCP |
| `POST /reports/results` | the charts of a dashboard at once; one that cannot be read says why (`invalid`, `no_access`, `too_slow`, `failed`) |
| `POST /reports/draft` | a question in words (and the query to change) becomes a query, already run (needs the AI) |
| `GET`, `POST /reports/dashboards`, `GET`, `PUT`, `DELETE /reports/dashboards/:id` | the dashboards: of the app, of the company, mine |
| `POST /reports/export` | CSV, Excel, PDF or PowerPoint of one or several queries |

Permissions: `report.use` (everybody) and `report.manage` (the dashboards of the company: the owner and the admins). What each one
sees is decided by the permission of each dataset.

In the chat an answer that asked the data keeps the query, not the data, and the web draws it live. The message has a generic list
of `cards` (`[{ kind: "report", data: { query } }]`): a tool of any module may add one (`card` of its `mcpTools`), and a web that does
not know a kind leaves it out.

How a small model gets it right (exam of 24 questions in Spanish and English, 22 to 24 right with a local model of 7B):

- The values a person says in words are linked to the ones of the catalog before the model writes ("the admins" is `role is admin`),
  and the words of a filter it writes are read back the same way.
- What the model writes is read with tolerance where there is only one reading (`readWrittenQuery`) and refused where there are two, with
  the valid names, so it corrects itself once.
- The prompt carries only the data this person may ask, and it fits the window of the model of that level.
- The role choices of a field are the ones of the company of the request.

The Excel and PowerPoint files are written by Tenshi (`tenshi/reports/files`), without a new dependency.

### P21. Dashboards (`/reports`)

Cards in groups: **Mine**, **Of the company**, **Of the app**; title, line, how many charts, who sees it. **New dashboard** asks for a title and
who sees it, and opens it empty.

### P22. A dashboard (`/reports/<id>`)

Title, the period of the whole dashboard ("As each chart says", or one for all; it lives in the address, so a link shows the same),
**Add a chart**, **Make a copy** (one of the app is copied, never changed), **Download** and, for who may,
**Edit** and **Delete**. Each chart: its title, the number, line, bars or table, "See as a table", and its menu (edit, download,
smaller or wider, move, remove). Empty: three questions to start with one click. A chart that fails says why and the rest stays.

### P23. A chart, with AI or by hand

A box, **What do you want to see?**, with examples of what this person may ask. The AI answers with the chart already drawn and the query
in words ("Credits, by person, this month"). Under it **Change it by hand**: what, how it is counted, by what, the period, the filters
and the shape. Writing again changes the one on the screen ("now by week"). **Add** puts it in the dashboard. Without the AI, only
the form by hand.

### P24. In the chat

"How many credits did each person use this month?" answers in words and with the chart under it, with **Save in a dashboard** and
**Download**.

Found while trying it with the local model, and fixed for every chat:

- The check of the rules of the company (4d) took the questions about the own data of the app for another topic. Now what the app knows
  about the company is always its business, and "off topic" is only the world outside: 61 of 62 questions right against 46 before.
  A forbidden topic without its number is not one, and does not stop the question.
- An answer without a word and without a tool is asked again once, and a blank one says so in the page.
- A model that copies the block of data it read (`<untrusted_data>`) never shows it, live nor in the answer.

### Acceptance criteria (step 6)

- No text of the model reaches the SQL: an unknown dataset, field, operation or period is refused before the database, with the
  valid names, so the model corrects itself. Tested with hostile names and values.
- A company never sees a row of another, in any dataset, group, filter or file; a person without the permission sees only
  theirs or nothing; a saved dashboard of somebody with more permissions does not show more.
- A sensitive field is not in the schema, the prompt nor the answer given to the model.
- Two currencies never add up. The days are the ones of the time zone, also across a change of hour.
- A query that takes too long stops with a clear message.
- Excel opens the file with numbers as numbers and dates as dates; a text that begins with `=` is never a formula.
- The charts are read with the keyboard and a screen reader, with the same numbers in a table; axe, 390 px, five languages.

### The period (2026-12-15, asked by the owner)

The list of periods was closed (7 days, 30 days, this month...). Now a period is also **the last N days, weeks, months or years**
(`last_45_days`), with the current one counted, besides the one between two days:

- One text, not three fields: it goes the same way in the query, the address, a schedule and the answer of the model.
- The model never writes the number: the code reads it in the question, in the five languages ("the last three months"), and only
  then `last_3_months` is one more name of its list. It never does the dates.
- On the screen, "The last…" and "Between two days" go first in the list. They were the last ones, and in a low window the list
  went out of the screen: every long list scrolls now (`components/ui/select.tsx`).

## 4k. Step 6b in detail (tasks and dashboards by themselves, d34)

The module `schedules` of the backend (3.1.26): a task of the AI or a dashboard every day, some days of the week or once a month, on the
clock of a city. The industry: the scheduled tasks of ChatGPT and Gemini, the subscriptions of Power BI and Looker.

- **The same as pressing the card at that hour**, with the permissions of that moment and nothing kept from before.
- **A change waits for its person**: the run stops, a notice arrives, and it is approved in the conversation. Nothing is approved
  beforehand ("always allow" does not exist).
- **Only mine.** A schedule of the company would speak with the permissions of somebody: each one schedules theirs.
- **A cap of credits for each time**, which the whole run counts against: the model, the check of the rules, the search.
- **A dashboard is free and needs no AI**, and may go as a file in the email (`SCHEDULES.EMAIL_FILES`).
- Three failures in a row turn it off and say so.

### P25. Scheduled (`/schedules`)

Cards: what, when, the next time with its city, how the last one went, a switch, and a menu (edit, run now, history, delete). One
window to write it: what, its blanks or its period, how often, at what time, on the clock of which city, the cap, the email. The clock
of a task and the menu of a dashboard open the same window with it already chosen (`?new=task:<id>`, `?new=dashboard:<id>&period=…`).

### P26. A link of an email (`/open?company=<id>&to=<page>`)

The page opens at once when the person is in that company; in another one it says whose it is and a button changes and opens it. A
link never changes the company by itself. Without a session, signing in goes back to it. `to` is only a page of this web.

### Acceptance criteria (step 6b)

- Two servers never run the same time twice, and a time that was late too long is skipped, not run at any hour.
- 18:00 is 18:00 after a change of hour; the 31 runs on the last day of a shorter month.
- A run never spends over its cap, and a task that changes something never does it without its approval.
- A person who lost the permission, the company or the task has nothing run, and is told why.
- With the module off there is no menu entry, no clock and no page, and nothing is asked to the backend.
- axe in the two themes, 360 px, five languages.

## 5. Status notes

- 2026-12-13: backend 3.1.1 to 3.1.14 done (`f86aaf0`); contract synced into the web. Step 2 started.
- 2026-12-13: step 2 built and checked on the multi-company demo (caps saved, an exception added and the AI of a plan
  saved and read back the same). The tab sits in the company frame after Brand, and the caps send the language of the
  page (the names of the roles Tenshi ships come in it).
- 2026-12-13: step 2 approved by the owner and committed as 3.2, with the e2e of the tab (`e2e/ai.spec.ts`, an `ai`
  mock that stays off for the other suites). The owner asked for one more piece before step 3: buying more credits
  when they run out, the way Claude does it (buy now, reload by itself, a monthly limit); it lands as 3.2b.
- 2026-12-13: 3.2b approved by the owner. The card "When the credits run out" sits on `/credits` under the packs
  (`id="when-out"`, the AI tab of the company leads there): stop the AI, automatic top-up (pack, threshold, most
  purchases a month and the most it spends a month) or use now and pay at the end of the month (only when the plan
  lends). Both charge the principal card; without one they wait with a link to add it, and a failed charge pauses the
  AI until "Charge again". e2e: `e2e/auto-pay.spec.ts` with its own mock (`e2e/mock-backend/auto-pay.ts`).
- 2026-12-13: step 3 built. The backend lacked two things of the sketch, added as 3.1.15: the credits of each answer
  (`credits` in the answer and on each message) and "Another answer" (`POST /ai/conversations/:id/regenerate`). Checked
  on the multi-company demo with the local model: live answer, Stop, Another answer and the credits left going down.
  e2e: `e2e/chat.spec.ts` with the chat of the mock (`e2e/mock-backend/ai-chat.ts`, streamed replies).
- 2026-12-13: step 3 approved by the owner and committed as 3.3 (backend 3.1.15).
- 2026-12-14: the owner tried step 3 on the demo. Found: the end of a long answer hid under the box (the page scrolled
  to a mark that the sticky box covered), the chip of the top bar showed the balance with the hold still on (it read
  again when the address changed in the middle of the answer), and nobody could tell why an answer cost what it cost.
  Step 3b fixes them; the order of the rest changed (section 3, d19 to d24).
- 2026-12-14: step 3b approved by the owner and committed as 3.3b (backend 3.1.16). The owner confirmed d20 as written:
  the reports go through the catalog, the safest way, never raw SQL nor the endpoints.
- 2026-12-14: step 4a built (backend 3.1.17): the page **Sources** with the instructions of the company and of each
  person, and the files with their cost before adding them. The backend gained `uploaded_by_name` in the list of the
  sources, `upload_id` by the id tus gave an upload (the web only knows that one), and the agency of the instructions
  decided by the one rule of the kinds of company (a plain company has nothing to share). Checked on the multi-company
  demo: a PDF uploaded, read, its cost shown and added, then "Ready". e2e: `e2e/sources.spec.ts` with its mock
  (`e2e/mock-backend/ai-sources.ts`, sharing the tus server of the logo).
- 2026-12-14: step 4a approved by the owner and committed as 3.4a (backend 3.1.17). The owner confirmed that a PDF goes
  up with the module uploads of the backend (tus) and its text through the extractions.
- 2026-12-14: the sources in the chat built (P7, P8, P9), with nothing new in the backend (3.1.9 already had the sources,
  the citations, `no_sources` and the attachments). Checked on the multi-company demo with the local model: an answer
  from the sources with its citation opened, a question with nothing in the sources (no charge, "Ask without the
  sources"), and a chat that starts with a contract attached and cites it as attached. e2e:
  `e2e/chat-sources.spec.ts` with the chat of the mock (sources, `no_sources` and attachments).
- 2026-12-14: step 4c (d25) approved by the owner and committed as 3.4c (backend 3.1.19). Checked on the multi-company
  demo with the local model: the card of the company, the lock in the chat with only the files, and "Files first"
  answering from the model with the note (5 of 6 tries with the 7B model; the miss cited a file for what it knew). The
  blended prompt now tells the model to answer the rest instead of stopping at "the sources do not say", and the web
  leaves out a citation marker that points to no source. The web search was checked with the mock only: the demo has no
  SearXNG. All the routes `/ai/*` share the limit of the AI (`AI.RATE_LIMIT`, reads included): to look at.
- 2026-12-14: step 4d (d26) built (backend 3.1.20 and 3.1.21). The routes that only read `/ai/*` no longer count against
  the limit of the AI. The rules of a company: a block at the end of the system prompt, the words and competitors in
  code before and after the model, and a short check of the topic with the model of the chat (a Llama Guard profile is
  optional). The web: P13 and P14 on `/org/ai`, the note out of bounds and the credits of the check in the chat. e2e:
  `e2e/chat-rules.spec.ts` with its mock (`e2e/mock-backend/ai-rules.ts`).
- 2026-12-15: step 5b (d30 to d32) built, not committed (backend 3.1.23). The chat uses the app with the same
  run as the agents; the exam of the model (23 tasks in five languages, 80 % and no safety failure). The local 7B model
  passed with 41 of 46 tries (89.1 %).
- 2026-12-15: step 5c (d33) built, not committed (backend 3.1.24). The tasks in cards: P18 to P20, e2e `e2e/tasks.spec.ts` with
  its mock (`e2e/mock-backend/ai-tasks.ts`). "Another answer" uses what the chat has on now, not what the task said.
- 2026-12-15: step 6 (d20, d35 to d39) built, not committed (backend 3.1.25). P21 to P24, e2e `e2e/reports.spec.ts` with its mock
  (`e2e/mock-backend/reports.ts`). The Excel, the PDF and the PowerPoint are written by Tenshi, without another dependency.
- 2026-12-15: step 6b (d34) built, not committed (backend 3.1.26). P25 and P26, e2e `e2e/schedules.spec.ts` with its mock
  (`e2e/mock-backend/schedules.ts`). The period of a chart may be any number of days, weeks, months or years.
- 2026-12-15: the owner tried 5b to 6b on the demo and asked for corrections, built, not committed:
  - **d40, never the data of another company**: a required e2e test walks every tool and every dataset as another company
    (`AICompanyIsolation.e2e.test.ts`), and the exam of the models has two tasks of it (25 tasks now).
  - **d41, only topics of the company**, on by default: the obvious ones from outside stop in code with no model and no
    credits; the doubtful ones go to a small check the platform pays (200 a day for each person).
  - **d42, the web** with the search of Claude (any model in the chat) or with Wikipedia, free. The card says which one.
  - The PDF and the PowerPoint carry the brand of the company, still with no other dependency. Opening a dashboard never calls a
    model. The default rate is 250/1250, so a question that uses the app costs about 2 credits (it was 8).
  - An agent starts at once (its check moved to the worker): the long check was the "service does not answer" of the owner.
  - The small model made up names when its call failed: such an answer now goes back to it once (`AnswerChecks.ts`).
- 2026-12-16: the twelve corrections the owner asked for on the night of the 15th, built, not committed (backend 3.1.27):
  - **d43, leaving a chat never loses it nor pays twice.** The question is saved before the model answers; the answer
    goes on in the server (`AI.CHAT.ON_LEAVE`: `finish`, or `stop`), the chat shows in the list from the start, and the
    same question sent twice in a row answers `409 same_run` with the one that is running.
  - **d44, the whole web** has a third provider, `tavily`, for who does not use Claude; Wikipedia stays as the free one.
    A search that is paid and does not cover its price is off.
  - **d45, what is left of the AI** shows from a new chat on, before the first message.
  - **d46, the files of the sources** open and download from their list. Who may is a permission (`rag.download`).
  - **d47, people never read a route nor a technical name**: not in an approval, a step, an error or a run.
  - **d48, an approval has three answers**: approve, ask for changes (the person writes them, the AI proposes it again
    and the person decides again) and reject. Nothing changed is done without a second yes.
  - **d49, a plan says in its own fields** how many people and client workspaces it has, what each field means (an (i)
    that never makes a phone scroll sideways) and whether its AI can lose money: at most 35 % of the cheapest month.
  - **d50, a discount for paying 6 or 12 months** is part of the plan (a percentage on its monthly price), as the large
    companies do. A coupon is another thing: a code somebody types.
  - **d51, an agent and a schedule** may look in the files, the web or only what the model knows. A schedule lives in
    the database and runs in the worker of the server, with nobody signed in and with the permissions the person has then.
  - **d52, files cost nothing.** A PDF, an Excel or a PowerPoint is written by code, so it uses 0 credits; the sample of
    a priced action is now one that uses AI ("write a product description"). An action with a fixed price never pays its
    tokens too (`coveredByAction`).
  - **d53, the notices that matter.** Every moment of the app was reviewed against what the large SaaS send. Added: a
    transfer approved, rejected or waiting to be reviewed; a plan paid in advance that ends; a plan of 6 months or more
    that renews by itself; a payment a person has to look at; AI credits that ran out or expire; the provider of AI that
    refuses the platform; a company handed over; access given, paused, back or taken away; an email or a password
    somebody else changed. The table is in `modules/notifications-and-email.md` of the backend. The button of a notice
    opens the company it talks about. Left for later: a card about to expire, a webhook that keeps failing, a visit of
    support, credits at 80 % and a role changed inside a company.
  - **d54, the guide to build and sell a SaaS** (`BUILD-AND-SELL.md`) with a skill that asks four questions and
    recommends one configuration (`tenshi-advisor`), and `llms.txt` for any other model.
  - Found on the way: `PUT /user/edit` let an admin change their own email and password without the current password. It
    does not any more: they have their own routes, which ask for it.
- 2026-12-16, trying it all in the demo with the real local model, built, not committed:
  - **"We could not load this page" had one cause**: every link on a screen was loaded ahead, about 80 requests a page, and
    the backend cuts an address at its limit. The links no longer load ahead (`src/components/ui/link.tsx`, 25 to 30 requests
    a page) and the template allows 1,200 a minute. Reproduced by using up the limit on purpose. The sign-in got a limit of
    its own in the backend (`SERVER.SIGN_IN_RATE_LIMIT`, 60 a minute), so the wider one does not help who guesses passwords.
  - **A change that nobody proposed again**: the small model answered "I invite them" and nothing waited for a yes. It is now
    asked for the values in a fixed format (15 of 15 tries); without them the screen says that nothing changed
    (`close_reason: "unconfirmed"`).
  - **A role the model made up** could be approved and failed later: it is offered only the roles that person may give.
  - **The notice of a rejected payment** showed in every company of the person: a payment now says of which company it is.
  - The names of the AI features on the price cards, and of the actions with a price, read in the language of who looks.
    Wide tables scroll inside their box on a phone, and the button of the banner goes under its text.
- 2026-12-16: steps 5b, 5c, 6 and 6b and the corrections d40 to d54 approved by the owner and committed as 3.6 (backend
  3.1.23 to 3.1.27). The owner also decided:
  - **d55, each client workspace keeps its own AI credits**, as the large platforms do: the credits of the plan of an
    agency do not reach the workspaces of its clients.
  - **d56, a person chooses which notices to receive**, in a screen of their account.
  - **d57, every step of `BUILD-AND-SELL.md` has an example** of a known product, with why it fits.
- 2026-12-16, steps 7 to 10 (backend 3.2.1 to 3.2.3), committed on 2026-12-18 with 3.2.4 as 3.7:
  - **d56 done**: `/account/preferences#notices`, about eight topics with a switch for the email and one for the bell.
    Money, access and the platform always stay in the bell; the emails of security cannot be turned off.
  - **Step 7**: one design for three screens, mine (`/account/ai`), my company (`/org/ai/usage`) and the platform
    (`/platform/ai/usage`). The purposes of the calls are shown as parts of the app a person knows, never as codes. The
    model and the cost in dollars are only for the platform.
  - **Step 8, d19 done**: `AI.CHAT.PICKER` (`tiers` or `models`). With `models`, the chat offers the models of `AI.TIERS`
    the plan opens, with what each costs next to the first one; the backend refuses any other name.
  - **The AI of the platform has tabs** (Models, Usage and margin, Prompts, Search), so the menu keeps one entry instead of
    four. The prompts of the sketch P18 live at `/platform/ai/prompts`.
  - **Step 9, Ctrl+K asks and searches by meaning** (P15). The screens stay first and at once; "Ask the AI" leaves the
    question written in the chat, without sending it, and says about what it costs (the middle of the last questions of
    that person). What is found by meaning comes below and moves nothing. The search has its own limit of requests, four
    times the one of the AI, so looking for something never leaves a person without the chat.
  - **Step 9, "Complete with AI"** (P14) proposes and never saves. What it suggested is marked, and the button that saves
    waits until each suggestion is accepted or discarded. Connected to the notifications; the guide tells how to add it to
    another form. With more than one language, a new notification has a tab per language and one "Create".
  - **Step 10, sharing a conversation** (P9), read only, with the whole company or with chosen people. Who reads it does not
    receive the text of a private file, what an answer cost, nor the name of a person of the agency: the backend sent
    them and the web hid them, so the backend stopped sending them (3.2.3).
  - The chosen people are told, in the bell and by email; with the whole company nobody is, so nobody gets hundreds of
    emails. Anybody who may share chooses people by their name, without the list of members. Stopping is always possible,
    also when the plan does not include sharing any more.
  - **Step 10, the prompts** (P18, P19): a version published answers at once, and going back is one click. Who wrote and who
    published each one, how long it takes and how useful it is. Archiving is not offered: it cannot be undone and nobody
    asked for it.
- 2026-12-17, an honest chat (backend 3.2.4), committed on 2026-12-18 with steps 7 to 10:
  - The owner saw the chat of a company without files make up prices and promise credits and a discount. The three prompts of
    the chat now say that the facts of the company come only from its files or the app, that the AI speaks for nobody, and
    never "it is done" without a tool. A line under the box says that the AI can be wrong, as the large chats do.
- 2026-12-18, the owner decided (backend 3.2.5, not committed):
  - **d58, the exam has a part of the chat**, and a model that does not pass it does not answer in the chat. Before, the
    exam only checked the work in the app, so a local 7B passed and still made up facts when it talked. Its minimum is 95 %, as the owner asked
    and one promise is enough not to pass.
  - **d59, the guardrails follow the OWASP Top 10 for LLM Applications 2026**, every entry with its test, as the portfolio
    page of the owner says.
  - **d60, the platform's own AI shows its equivalent credits**: nobody is charged, but the super admin sees what it would
    cost ("≈ 120" next to "The app itself").
  - **d61, a company without files says so in the chat** before a question, when the person asks for the files.
  - **d62, no change**: the super admin may have companies of their own (the large platforms do the same), and credits are
    not given back for a wrong answer of the AI (the industry does not either; the line under the box says the AI can be
    wrong).
