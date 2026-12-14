# AI: chat, levels, plans and monthly caps

How much AI a company may use, what each plan brings of it, and who in the company spends it. This page grows with
phase 3 (the sources, the agents and the usage come next). Everything here is **optional**: an app without
the module `ai` shows none of it, with no empty menu and no dead address.

| Switch (backend)                     | What it turns on                                                       | Menu and screens                                               |
| ------------------------------------ | ---------------------------------------------------------------------- | -------------------------------------------------------------- |
| module `ai` off                      | nothing of the AI                                                      | no **AI** tab, `/org/ai` is a 404, no AI section in plans      |
| module `ai` on, `credits` off        | the AI without credits (free models, no caps)                          | the AI section of the plan editor without credits or the check |
| modules `ai` and `credits` on        | credits per plan, monthly caps, the check "Can this plan lose money?"  | tab **AI** (Company area) and the full AI section of a plan    |
| `CREDITS.CAPS.ENABLED` = `false`     | no monthly caps: a company spends its credits freely                   | the **AI** tab says the caps are off                           |
| `AI.PLAN_FEATURES` (list)            | the pieces of the AI sold by plan (`agents`, `complete`, `share`, ...) | one switch per piece in the plan editor                        |
| `AI.FREE_PLAN_PAID_MODELS` = `packs` | a free plan may use the paid models only with bought credits           | —                                                              |
| `AI.FREE_PLAN_PAID_MODELS` = `never` | a free plan uses only the models that cost nothing                     | —                                                              |
| `AI.MARGIN.PLAN_MAX_PERCENT` (35)    | the most of the price of a plan its AI may cost in the worst case      | the limit of the check in the plan editor                      |
| `AI.FEATURES.CHAT` = `false`         | no chat                                                                | no **Chat** in the menu, `/ai/chat` is a 404                   |
| `AI.FEATURES.FEEDBACK` = `false`     | no votes on the answers                                                | no **Useful / Not useful** in the chat                         |

The web does not read these from its own settings: it asks `GET /ai/features`, `GET /ai/tiers` and `GET /me/context`, and
the backend wins. The tab **AI** needs companies (`TENANCY.MODE=multi`).

> **Is this standard?** Yes. Credits included per plan with rollover and paid overage is how OpenAI, Anthropic, GitHub
> Copilot and Cursor sell AI to teams; a cap per workspace and per member is in ChatGPT Enterprise, Notion AI and Slack AI;
> a standard and an advanced model by plan is the usual split.

## The chat: `/ai/chat`

Menu **Chat** (Workspace area), for whoever may use the AI (`ai.create`). With companies it is the chat of the company
entered: the conversations are yours, inside that company.

| Piece               | What it does                                                                                                                                                                                                                                                                                                                                                |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Conversations       | **New conversation**, the ones of **Today** and **Earlier**. Each one is renamed or deleted for good from its menu (⋯). On a phone they open from **Conversations**.                                                                                                                                                                                        |
| Live answer         | The answer is written as it comes, at an even pace (a few words at a time, never far behind what came), and the page follows its end; scrolling up to read stops that, and **Go to the end** (↓) comes back. **Stop** ends it: what was written stays, marked **Stopped**, and only that is charged.                                                        |
| Cost of each answer | Under each answer, the credits it took ("4 credits") and **Why it cost this** (i): the tokens the model read (the question, the earlier part of the conversation and the instructions) and wrote, with a link to **How the AI charges** on `/credits`. Under the box, the credits left; the chip of the top bar reads them again when an answer is charged. |
| Another answer      | Only on the last answer: the same question again, and the new answer takes the place of the old one. Both are charged; the old one is no longer shown.                                                                                                                                                                                                      |
| Copy                | Copies the answer as it was written (Markdown).                                                                                                                                                                                                                                                                                                             |
| Useful / Not useful | **Not useful** asks why (the reasons of `AI.FEEDBACK.REASONS`) and an optional comment. Pressing the vote again takes it back.                                                                                                                                                                                                                              |
| Citations           | When the answer used the sources of the company: small numbers (`[1]`) in the text and, under it, the list of sources.                                                                                                                                                                                                                                      |
| Level of AI         | **Standard AI**, or a choice with **Advanced AI** when the plan has it.                                                                                                                                                                                                                                                                                     |

How it works: the browser asks the web (`POST /ai/chat/stream`); the web asks the backend with the token of the session
and passes the answer on as it comes (Server-Sent Events), so the token never reaches the browser. A new conversation
takes its address (`/ai/chat/<id>`) with the first words of the answer, so a reload keeps it. A conversation shared with
you is read only (it comes with sharing, step 5).

The even pace is `revealStep` in `chat-rules.ts` (at least 2 characters a frame, all that came within about a third of a
second, cut at the end of a word); with "reduce motion" in the system the text shows as it comes. Following the end is
`useStickToBottom`: the page scrolls, not a box inside it, so the end of the page is where the box of the question sits
under the last answer. The tokens of each answer come from the backend (`usage` of each message, backend 3.1.16).

### When the AI is refused

| What happened                                                       | What the person sees                                                                                                                                                                 |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The cap of the company is used up (`402 credit_cap`, `cap: wallet`) | The sheet "You reached this month's AI cap": used and cap, a bar and the day it starts again. Who manages the billing gets **Change the caps** (`/org/ai`); the others, whom to ask. |
| Their own cap is used up (role or exception, `cap: person`)         | The same sheet, about their own monthly cap, and whom to ask: nobody raises their own cap, not even who manages the billing.                                                         |
| The wallet has no credits (`402 insufficient_credits`)              | The sheet of the credits, with **Buy credits** for who pays.                                                                                                                         |
| Anything else (too many questions, the AI not available)            | A message above the box.                                                                                                                                                             |

In every case the question goes back to the box, so nothing written is lost. For the cap of the company, the backend also
notifies who manages the billing. Buying credits never raises a cap: that is why who manages the billing gets **Change the
caps** and not **Buy credits** when a cap is the reason.

### Which one do I choose? (ask again)

| You want                                     | Use                           | Example                              |
| -------------------------------------------- | ----------------------------- | ------------------------------------ |
| A different version of the last answer       | **Another answer**            | the same question, worded better     |
| Something else about the same topic          | a new question                | "And for restaurants?"               |
| To end a long answer that goes the wrong way | **Stop**, then a new question | a list of 40 items when you wanted 5 |

> **Is this standard?** Yes. A live answer with Stop, regenerate on the last answer, thumbs up and down with a reason, and
> conversations by day with rename and delete are how ChatGPT, Claude and Gemini work.

## The AI of a company: `/org/ai`

Tab **AI** of the Company area, for whoever holds `organization.billing` (the owner by default). Others do not see it.

1. **Cap of the whole company.** The most credits the company may spend this month, what is used, a bar (yellow from 80 %,
   red at the cap) and the day it starts again (the first day of the next month, UTC). Empty: no cap.
2. **Cap of each person, by role.** One row per role **below yours** (you never see your level or above). Credits per
   person per month: `0` is "No AI", empty is no cap.
3. **Exceptions.** A person with their own cap instead of the one of their role, with what they used. **Add exception**
   lists only the members of a role below yours; **Remove** gives them back the cap of their role.
4. **When the credits run out.** A summary of the automatic payment: a pack bought by itself ("When 200 are left, a pack
   of 1,000 is bought by itself, at most 3 a month"), the overage paid with the next bill, or nothing. It is changed in
   [Credits](credits.md#3-when-the-credits-run-out), like the "extra usage" of Claude.
5. **Level of AI.** Standard always; advanced when the plan has it. When it does not, why, and **Change plan** when the
   plan is the reason.

Each row saves alone and the screen shows what the backend answers. The backend refuses a role or a person at your level
or above (403) and any cap while the caps are off (409).

### Which cap do I use?

| You want                                        | Use                          | Example             |
| ----------------------------------------------- | ---------------------------- | ------------------- |
| The company never spends more than its budget   | the cap of the whole company | 20,000 a month      |
| Everyone of a team has the same allowance       | the cap of the role          | Sales: 300 each     |
| A role does not use AI at all                   | the cap of the role at `0`   | Client: 0 ("No AI") |
| One person needs more (or less) than their team | an exception                 | Ana (Sales): 800    |

An exception replaces the cap of the role; the cap of the company counts for everyone. A person stops at the first cap
reached.

## The AI of a plan (plan editor)

With the module `ai`, the plan editor (`/platform/plans/new` and `/platform/plans/{id}`) has a section **Artificial
intelligence**. It edits parts the plan already has; the generic lists of the editor (limits, features, credits) do not
show these keys again and keep every other key.

| Field                                      | What it saves in the plan                                   |
| ------------------------------------------ | ----------------------------------------------------------- |
| **Advanced AI** (switch)                   | feature `ai_advanced`                                       |
| **AI credits each month**                  | credits of type `ai` (empty: the plan gives none)           |
| **Unused credits kept, up to**             | rollover of `ai` (empty or 0: they expire at the month end) |
| **Overage at the end of the month, up to** | overage of `ai` (empty or 0: off)                           |
| **Source files** / **Source space (MB)**   | limits `rag.documents` / `rag.storage_mb` (module `rag`)    |
| one switch per piece of `AI.PLAN_FEATURES` | features `ai_<piece>` (for example `ai_agents`)             |

### Which one do I pick: kept, overage or packs?

- **Kept (rollover)**: the person who pays a month and does not use it keeps it. Fair and simple; `1×` the month is the
  usual top. Example: 5,000 a month, kept up to 5,000.
- **Overage**: the AI never stops in the middle of the work, and the extra is billed at the end of the month. For teams
  that cannot wait; it needs a card the platform can charge. Example: up to 2,000 extra.
- **Packs**: nothing is owed; when the credits run out the company buys a pack (or one is bought by itself). The safest
  for you, and the only one for a free plan.

### Can this plan lose money?

Under the fields, a panel takes the worst case: every AI credit of a month spent in the most expensive model the plan may
use, against the price of one month in dollars. **Good** under the limit (`AI.MARGIN.PLAN_MAX_PERCENT`, 35 % by
default); **Too high** over it, and the backend refuses to save the plan. A free plan uses only the models that cost
nothing; a plan paid once (lifetime) should sell its AI as packs. The panel needs the module `credits` and the super admin
(`GET /ai/margins`).

## What the template lets you turn off

- The whole AI: module `ai` off.
- The caps: `CREDITS.CAPS.ENABLED=false` (the tab says so).
- The pieces sold by plan: an empty `AI.PLAN_FEATURES` hides their switches.
- The chat (`AI.FEATURES.CHAT=false`) or only its votes (`AI.FEATURES.FEEDBACK=false`).

## Where to look in the code

- `src/features/ai/`: the tab **AI** (`ai-page.tsx`), its calls (`dal/caps.ts`, `dal/ai.ts`), the action of the caps
  (`actions/caps.ts`) and its rules (`rules.ts`).
- `src/features/ai/chat-page.tsx`: the chat. Its calls (`dal/chat.ts`), the route that passes the live answer on
  (`chat-stream.ts`, `src/app/(shell)/ai/chat/stream/route.ts`), the hooks of the live answer and of a conversation
  (`components/use-chat-stream.ts`, `components/use-chat-thread.ts`), its actions (`actions/chat.ts`) and its pure
  rules (`chat-rules.ts`, `answer-blocks.ts`: the Markdown of an answer drawn with React, never as HTML).
- `src/features/billing/plan-ai.ts` and `components/plan-ai.tsx`: the AI section of the plan editor and the worst case.
- Spec: `specs/120-phase-3-ai.md`.
