# The business panel: `/platform/metrics`

How the business is doing, on one screen for the platform: the recurring revenue now, who pays, who leaves and why. It is
read from **one** call of the backend, `GET /subscriptions/metrics`, and exists only where the module **billing** is on. It is
a **platform** screen: only a role with the permission `subscription.metrics_read` sees the menu entry and the page. In a
multi-company app a company role (its owner or admin included) never has it: the backend answers `403` and the web shows no
entry, no page and no CSV. Every request asks the permission again in the server.

> **Are these the standard metrics?** Yes in the main. MRR (monthly recurring revenue) is the monthly-normalized value of the
> active and past-due subscriptions with trials and free plans left out, ARR is MRR times 12, and churn is the subscriptions
> that ended over the ones that paid at the start. This is how Stripe Billing analytics and most dashboards define them. The
> two differences (the base of the churn rate and the conversion of trials) are explained below, in «Which one do I choose?».

## What the screen shows

### The rules it follows

- **Money is by currency and never added.** `{ "USD": 12000, "CRC": 450000 }` is shown as two lines, one per currency, in the
  format of the language. A total across currencies would need an exchange rate nobody agreed on, so it does not exist.
  Amounts arrive as minor units (cents) and the web divides by the digits of the currency, never by 100.
- **A card without data says so.** «No data» (a ratio with nothing to divide) or «No amounts» (no money yet) is shown instead of
  a zero that looks like a result.
- **Each card has an info icon** (also reachable with the keyboard) with the definition of the backend, in English and in
  Spanish. The definitions are repeated below.
- **Counted by company or by account.** In a multi-company app every count is of companies; in a single-company app, of
  accounts (`counted_by`). The screen says which.

### The range and the switch

| Control                                           | What it does                                                                                                                                        |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| **30 days** (default), **90 days**, **12 months** | The range of the numbers «of the range». It lives in the address: `?range=90d`.                                                                     |
| **Custom**                                        | `From` and `To` (whole days, UTC: the day `To` is included). At most **366 days**; a range that cannot be used shows the last 30 days and says why. |
| **MRR switch**                                    | `mrr_past_due`: count the customers that are in their grace days (**Included**, the default) or leave them out (**Excluded**).                      |
| **Download CSV**                                  | The same numbers as a file, made on the web server (below).                                                                                         |

The cards «now» (MRR, ARR, active, in trial, past due, cancel scheduled, complimentary) do not depend on the range; the cards «of the range»
(new paying customers, revenue, churn, conversion) do.

### The cards and their definitions

These are the definitions of the backend (`docs/en/modules/billing.md`, section 3.8) as the cards show them.

| Card                     | Definition                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **MRR**                  | Monthly recurring revenue now, by currency. What the next renewal of every active subscription charges, per month (a year is divided by 12), with the recurring discount of the coupon taken off and never the credit. A past-due subscription in its grace days counts unless you exclude it. Trials, paused companies and prepaid or lifetime prices do not count. A coupon that applies `once` is not a recurring discount: the MRR keeps the full price. |
| **ARR**                  | Annual recurring revenue: the MRR times 12, by currency.                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Active**               | Current paying subscriptions. A paused one (its company is suspended) is only counted as paused.                                                                                                                                                                                                                                                                                                                                                             |
| **In trial**             | Subscriptions in a free trial now.                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Past due**             | Subscriptions whose renewal failed and are still inside the grace days (`PLANS.GRACE_DAYS`).                                                                                                                                                                                                                                                                                                                                                                 |
| **Cancel scheduled**     | Subscriptions that end at the end of the period. They are also counted in active, in trial or past due, because they still pay until then.                                                                                                                                                                                                                                                                                                                   |
| **Paid seats**           | The seats paid today in the plans that are charged [per person](plans-and-prices.md#charging-per-seat-per-person) (`paid_seats`). The ones of a complimentary plan, a trial or a paused company do not count. The card appears only when there is at least one; the table of the plans and the CSV have them too.                                                                                                                                            |
| **Complimentary plans**  | [Plans the platform gave](subscriptions.md#giving-a-plan-the-complimentary-plan) and are running now (`complimentary_active`). They pay nothing, so they are not in the MRR, in active nor in the new paying customers.                                                                                                                                                                                                                                      |
| **New paying customers** | New customers that pay in the range: **new paid subscriptions plus free trials that converted** (`new_subscriptions` + `trials_converted`). A purchase that replaces another plan of the same owner is not new.                                                                                                                                                                                                                                              |
| **Revenue of the range** | What was charged with success in the range minus what was refunded in it, by currency. Plans **and packs of credits**. Empty when the module payments is off.                                                                                                                                                                                                                                                                                                |
| **Churn**                | Subscriptions that ended (canceled or expired) in the range, and the churn rate: those that ended divided by the paying subscriptions at the start of the range (`active_at_start`). A free trial that never paid and a plan replaced by another plan of the same owner are not churn.                                                                                                                                                                       |
| **Trial conversion**     | Free trials whose first paid period started in the range, over the trials that started in it. It is a ratio of the range, not of a cohort: with a short range it can pass 100 %. A trial that became paid with a charge of 0 (a coupon of 100 %, or credit) is converted too.                                                                                                                                                                                |

### The charts

| Chart                           | What it draws                                                                                                                                                                                                                                                                           |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Last 12 months**              | New and ended subscriptions of each of the last 12 calendar months (bars). The revenue of each month, by currency, is in its table. The MRR of a past month is not drawn: the backend does not keep the coupon or the credit of that moment, and an invented number is worse than none. |
| **Why subscriptions ended**     | Horizontal bars, one per reason (below).                                                                                                                                                                                                                                                |
| **Subscribers and MRR by plan** | Horizontal bars with the subscribers of each plan; the MRR of each plan, by currency, is in its table. A plan that was deleted shows as «Plan removed».                                                                                                                                 |

Every chart is **accessible**: it has a text alternative that says what it shows, and **«Show as a table»** opens the same
numbers as a real table for who cannot see the colors or prefers to read. The colors come from the design system (tokens, never
raw colors) and the chart is checked in the light and the dark theme. No color is the only carrier of meaning.

**The exact value.** Every bar (or row) shows a tooltip with the month or the name and the exact values, in the same
currency and number format as the cards. It opens with the mouse, with the keyboard (Tab enters the chart, the arrows,
Home and End move, Esc closes) and with a tap on a phone, it stays inside the screen at 390 px and follows the light and the
dark theme. Each bar also has an `aria-label` with the same text, and the table keeps being there. Hover tooltips on charts
are the standard of the industry (Stripe, Vercel, Linear).

> **The choice of library.** The charts are hand-written SVG and CSS, with no charting library. Reason: there are three simple
> charts (bars), the library would add 50 to 100 KB of JavaScript to every build, its colors would have to be forced into the
> design tokens, and its accessibility (text alternative and table) would still be ours to write. If you need zooming
> or time axes later, Recharts or visx are the usual choices; the data already arrives in the shape they expect.

### The reasons of churn

`churned_by_reason` adds up to `churned`. Every reason has a text in English and in Spanish (a reason the backend adds later is
counted under «No reason given», never lost):

| Code                  | English                          | Español                             | Who decides it                              |
| --------------------- | -------------------------------- | ----------------------------------- | ------------------------------------------- |
| `too_expensive`       | Too expensive                    | Muy caro                            | The customer, when canceling                |
| `missing_features`    | Missing features                 | Faltan funciones                    | The customer                                |
| `not_using`           | Not using it                     | No lo usa                           | The customer                                |
| `switching`           | Switching to another product     | Se pasa a otro producto             | The customer                                |
| `other`               | Other reason                     | Otro motivo                         | The customer                                |
| `organization_closed` | Company closed                   | Empresa cerrada                     | The platform (the company was closed)       |
| `admin`               | Ended by an admin                | Terminada por un admin              | The platform (an admin ended it)            |
| `provider_canceled`   | Canceled by the payment provider | Cancelada por el proveedor de pagos | Stripe or PayPal ended it                   |
| `unknown`             | No reason given                  | Sin motivo                          | Canceled with no reason                     |
| `expired_unpaid`      | Expired after a failed renewal   | Venció tras una renovación fallida  | The renewal failed and the grace days ended |
| `expired`             | Prepaid period ended             | Terminó el periodo prepagado        | A prepaid or lifetime subscription ended    |

`plan_replaced` (the customer bought another plan) is not a key: it is not churn, the customer is still there. The reasons the
customer can choose in the cancel form come from `GET /app/capabilities` → `billing.cancel_reasons`, so the form and the panel
never disagree.

## The CSV

**Download CSV** sends the same numbers as a file (`metrics-<from>_<to>.csv`). It is made **by the web server**, from the same
call the page makes, so the token never reaches the browser and the file always matches the screen. The columns are
`section,metric,currency,value`: one row per number, and one row per currency for money. It opens in Excel and Sheets (UTF-8
with a mark of order, CRLF lines), and the cells are escaped so a name that starts with `=` cannot run as a formula. The route asks
for the session and the permission, answers `403` otherwise, and the file is never cached.

## Which one do I choose?

- **Count the grace days in the MRR?** Leave the switch on **Included** (the default) to count a past-due subscription while it
  keeps working: the customer can still pay, and Stripe counts it too. Choose **Excluded** for the conservative view (only what
  has been paid).
- **Which base for the churn rate?** The panel divides by the subscribers at the start of the range: the simple standard, a base
  you can check by hand (`active_at_start`) that does not move when you change the end of the range. Stripe divides by the
  subscribers at the start **plus** the new ones, which gives a lower rate when many joined. If you want Stripe's number, divide
  `churned` by `active_at_start + new_subscriptions + trials_converted` (all three are in the CSV).
- **Is the conversion of a cohort?** No, of the range: read it over 90 days or 12 months, not 30, if few trials start.
- **Show the panel to other roles?** Give them `subscription.metrics_read` in the roles screen. It is separate from
  `subscription.get_all` because listing subscriptions does not need to show the revenue.

## What the template lets you turn off

| You turn off…     | What disappears                                               |
| ----------------- | ------------------------------------------------------------- |
| module `billing`  | The entry, the page and the CSV (they answer 404 / no access) |
| module `payments` | Nothing of the panel, but **Revenue** says «No amounts»       |
| the permission    | The entry, the page and the CSV for that role                 |

Single-company and multi-company apps both work; the screen says whether it counts accounts or companies.

## Where to look in the code

`src/features/metrics` (`rules.ts` has the format, the range, the reasons and the CSV, with its tests; `components/charts.tsx`
the charts), the mock in `e2e/mock-backend/metrics.ts` and the browser tests in `e2e/platform-metrics.spec.ts` and
`e2e/real/metrics.spec.ts`.
