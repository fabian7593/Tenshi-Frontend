# Phase 3: AI (levels, caps, chat, sources, agents, complete with AI, search, usage, prompts)

Status: **step 3 in progress** (steps 2 and 2b approved). The plan and its visual direction were approved by the owner on 2026-12-12 (decisions
d1 to d18, in the sketches `bocetos-fase3/index.html`, outside the repository). Every step still ends in the owner gate:
summary, how it works, the app running locally, approval.

Read first: [000-constitution.md](000-constitution.md), [030-roles-and-navigation.md](030-roles-and-navigation.md),
[040-design-system.md](040-design-system.md), [100-phase-2-saas.md](100-phase-2-saas.md) (plans, credits) and
[110-saas-shapes-and-roles.md](110-saas-shapes-and-roles.md). Backend guides: `ai-and-agents`, `credits`, `billing`.

## 1. Goal and non-goals

**Goal:** the AI of a Tenshi SaaS, usable and sold the way the big products do it, and never at a loss: who may use
which level, how much each company, role and person may spend, and the screens where the AI is used.

**Non-goals:** MCP screens (phase 4); a screen to pick models per call (the levels hide the models); any paid provider
in the tests (the fake provider, and a real try only against a local model).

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
| 4. Sources | the sources of each space, limits and cost before an upload | `/rag/*` |
| 5. Sharing | share a conversation read only, continue in my copy | `/ai/conversations/:id/share` |
| 6. Agents | runs, approvals, history | `/ai/runs` |
| 7. Complete with AI | the button in the forms that turn it on | `/ai/forms` |
| 8. Search | Ctrl+K by meaning, "Ask the AI" | `/ai/search` |
| 9. Usage and spend | credits and tokens in one view; my cap; automatic payment | `/ai/usage/summary`, `/me/credits/auto-pay` |
| 10. Platform AI | margins, models paused, prices | `/ai/margins`, `/ai_credit_rate` |
| 11. Prompts | versions, A/B tests, state of the search by meaning | `/ai/prompts` |
| Closure | configuration, docs, languages, tests, demo | |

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
editor says it will not be saved, and the backend refuses it anyway (400 `AI.MARGIN.PLAN_MAX_PERCENT`). A plan without a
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
