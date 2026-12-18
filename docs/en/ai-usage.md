# The use and the cost of the AI

Three screens with the same cards and charts: what **I** used, what **my company** used and, for the platform, what the AI
**brought in, cost and left**. They need the module `ai` of the backend; without the module `credits` they count tokens instead of credits.

| Screen               | Who sees it                                                                | Where                                                      |
| -------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------- |
| **My AI usage**      | everybody who may use the AI, only their own                               | Account, tab **AI usage**                                  |
| **AI usage**         | who holds `ai.usage_organization` (the owner; in a project with companies) | Company area, **AI**, tab **Usage**                        |
| **Usage and margin** | the super admin                                                            | Platform, **AI of the platform**, tab **Usage and margin** |

> **Is this standard?** Yes. OpenAI, Anthropic and Cursor have a page of usage by day, person and model; the margin of each
> model is what a SaaS that resells AI looks at (Stripe calls it cost and margin of usage-based billing).

## What the screens show

| Part                     | What it says                                                                                                                     | Example                                   |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| **Credits used**         | What the AI took from the credits, and the cap of the month when there is one. Only in **This month**: the caps are of a month.  | "1,240, of the limit of 2,000 this month" |
| **Tokens**               | The pieces of words the AI read and wrote.                                                                                       | 186,000                                   |
| **Uses**                 | How many times the AI worked, and how many did not finish.                                                                       | "26, 1 did not finish"                    |
| **Useful answers**       | Of the answers somebody rated, the ones with the thumb up. "Nobody rated an answer yet" instead of a 0 %.                        | "88 %, 8 ratings"                         |
| **Day by day**           | A line with every day of the period, also the ones without use.                                                                  |                                           |
| **What it was used for** | The parts of the app a person knows: chat, agents, tasks, sources, reports, search, complete with AI.                            | Chat 520, Agents 410                      |
| **With which AI**        | The levels, Standard and Advanced. With `AI.USAGE.CUSTOMERS_SEE` = `models`, the models.                                         |                                           |
| **Who used it**          | Only in the company. A name opens the same screen of that person. "By itself" is what no person asked for (a scheduled reindex). |                                           |

The period is this month, last month, the last 30 or 90 days, or two days you choose (a year at most). It lives in the address, so a
link opens the same numbers. **Export CSV** downloads what is on the screen, with the same permission.

A chart can be changed (bars, line, table) and read as a table, as in [Reports](reports.md).

## The platform: is the AI paying for itself?

| Card                   | How it is worked out                                                                                                   | Example                            |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| **Charged in credits** | The credits spent × the price of the **cheapest** credit you sell. It is the worst case: what came in is this or more. | 1,830 credits × US$0.01 = US$18.30 |
| **Real cost**          | What the AI companies charge you. A model on your own server costs 0 here (its server is another bill).                | US$6.10                            |
| **Margin**             | What is left of each dollar charged: (18.30 − 6.10) ÷ 18.30.                                                           | 67 %                               |

Below, **by company** (or by person, in a project without companies) and **by model**. A model under `AI.MARGIN.MIN_PERCENT` (30) is
**stopped** by itself until somebody adjusts what it spends in credits: the button **Adjust its credits** goes there. "Review
its price" means that its price is older than `AI.MARGIN.PRICE_REVIEW_DAYS` (90).

If no credit is sold yet there is no price to compare with: the margin says so instead of showing a number.

**The app itself** is the use of the platform: the exams of the models and the tasks of the system. Nobody pays it, so instead
of its credits the table shows **≈ 120**, what it would cost in credits with the rates of today, with an (i) that says so.

## Which one do I choose? (what your customers see)

| You want                                             | Set in the backend                                                    |
| ---------------------------------------------------- | --------------------------------------------------------------------- |
| Customers see levels, never the models (recommended) | `AI.USAGE.CUSTOMERS_SEE` = `tiers`                                    |
| Customers see the models (they also pick them)       | `AI.USAGE.CUSTOMERS_SEE` = `models`, with `AI.CHAT.PICKER` = `models` |
| A manager sees the use of the company too            | give the role the permission `ai.usage_organization`                  |

The real cost in dollars is only for the platform, whatever you choose.

## Where to look in the code

- `src/features/ai-usage/rules.ts`: the periods, the parts of the app (`areaOf`), the margin (`marginOf`). Pure, with tests.
- `src/features/ai-usage/load.ts` and `dal/usage.ts`: `GET /ai/usage/summary`, `/ai/feedback/summary` and `/ai/margins`.
- `pages.tsx` (company and mine), `platform-page.tsx`, `csv-handler.ts` (the files).
- A purpose of your own (`createAI().chat(..., { purpose: "product_description" })`) is counted in **Other**: add it to `areaOf` to give it a name.

Tests: `rules.test.ts` and `e2e/ai-usage.spec.ts`.
