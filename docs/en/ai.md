# AI: levels, plans and monthly caps

How much AI a company may use, what each plan brings of it, and who in the company spends it. This page grows with
phase 3 (the chat, the sources, the agents and the usage come next). Everything here is **optional**: an app without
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

The web does not read these from its own settings: it asks `GET /ai/features`, `GET /ai/tiers` and `GET /me/context`, and
the backend wins. The tab **AI** needs companies (`TENANCY.MODE=multi`).

> **Is this standard?** Yes. Credits included per plan with rollover and paid overage is how OpenAI, Anthropic, GitHub
> Copilot and Cursor sell AI to teams; a cap per workspace and per member is in ChatGPT Enterprise, Notion AI and Slack AI;
> a standard and an advanced model by plan is the usual split.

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

## Where to look in the code

- `src/features/ai/`: the tab **AI** (`ai-page.tsx`), its calls (`dal/caps.ts`, `dal/ai.ts`), the action of the caps
  (`actions/caps.ts`) and its rules (`rules.ts`).
- `src/features/billing/plan-ai.ts` and `components/plan-ai.tsx`: the AI section of the plan editor and the worst case.
- Spec: `specs/120-phase-3-ai.md`.
