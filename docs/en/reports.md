# Reports: `/reports`

Ask the data of the app in your own words, see the answer as a number, a chart or a table, keep it in a report that is up to
date every time it opens, and download it as Excel, PDF, PowerPoint or CSV. The pages exist only where the module **reports** is on,
and only a role with the permission `report.use` sees them. What each person reads is decided by the backend, row by row: see
`docs/en/modules/reports.md` of the backend for the catalog and its security.

> **Is this how the others do it?** Yes. A closed list of data with names for people (a _semantic layer_) is what Looker, dbt and
> Cube do, and «ask and it becomes a saved chart» is Power BI Copilot and Metabase. The AI never writes SQL: it chooses names
> of that list, Tenshi writes the query. It is the safest way, and the numbers never come from the model.

## A small example

1. **Reports** → **New report**, with the title «My month».
2. **Add a chart** and write «how many people joined each month». The chart appears already drawn.
3. Write «now by role»: the same chart changes.
4. **Add to the report**. Tomorrow it shows the numbers of tomorrow: a report keeps the question, never the data.

## The reports: `/reports`

At the top, three steps say how it works: choose or make one, run it, keep the result. Each card has its buttons:

- **Run now** opens the report and reads the data of that moment. A report without charts offers **Add charts** instead.
- **Schedule** makes it run by itself, with its file in the email if the person wants it; each result stays in [Scheduled](schedules.md)
  (only with the module `schedules` and the permission `schedule.use`).

Who has none of their own sees **You have no reports of your own yet**, with **New report** and the ready ones below.

Cards in groups, and a group without reports is not shown:

| Group              | Who makes them                                            | Who sees them                                            |
| ------------------ | --------------------------------------------------------- | -------------------------------------------------------- |
| **Mine**           | Any person with `report.use`                              | Only that person                                         |
| **Of the company** | Who has `report.manage` (the owner, the admins)           | The whole team, or only some roles                       |
| **Of the agency**  | The agency, with «The companies of my clients see it too» | The companies of its clients (only an app with agencies) |
| **Ready to use**   | The app (`defineModule({ dashboards })`)                  | Everybody who may read at least one of its charts        |

Tenshi brings two: **The team** and **Use of the AI**. One of the app is not changed: **Make a copy** gives you your own.

## A report: `/reports/<id>`

- **Period.** «As each chart says», or one for all of them. It lives in the address (`?period=last_45_days`), so a link shows
  the same thing to who opens it. Reloading or going back keeps it.
  - **The last…**: the number the person writes, of days, weeks, months or years. It moves with the calendar and counts the current
    one too: in December, the last 3 months are October, November and December so far. Up to 999 days, 260 weeks, 120 months or 20 years.
  - **Between two days**: any two dates, which stay still. With only one of them, from that day on or up to that day.
  - The most common ones («Last 7 days», «This month», «Last year»), with one click.
- **Run now** reads the data again without leaving the page, and beside it is the time of what is on the screen («Data of 9:41:07 AM»).
  Opening the report, reloading the page and choosing another period run it too.
- **Schedule** opens the window of [Scheduled](schedules.md) with this report already chosen, and with the dates that are being looked at.
- **Each chart** has a menu: change, size (small, half of the row, the whole row), move before or after, download and remove. It
  works with the mouse, the keyboard and a finger; there is no dragging to learn.
- **One that fails says why and the rest stays**: the person has no permission for that data, it took too long, or what it asks no
  longer exists.
- **Download**: the whole report as Excel (one sheet per chart), PDF or PowerPoint (one slide per chart). One chart may also
  be a CSV. The file is made by the backend, at that moment, with the permissions of who asks. The PDF and the PowerPoint
  carry the brand of the company (its logo or its letter, its color and its name).
- **Opening a report, changing it by hand and downloading it spend no credits**: they ask the database, not a model. Only
  asking for a chart in words does.

## A chart, in words or by hand

**What do you want to see?** takes a question and shows examples made with the data this person may read. Writing again changes the
chart on the screen («only the last month», «now by week»). Each question uses a few AI credits, and the window says so.

Under it, **Change it by hand** has every part of the query: the data, what to count, by what to split it, the conditions, the
period, the shape, the order and how many. It is there to correct what the AI understood, and it is the only way when the
AI is off. Changing something by hand costs nothing.

| It says…                              | It means                                                                          |
| ------------------------------------- | --------------------------------------------------------------------------------- |
| «That is not in the data the app has» | Nothing in the catalog answers it (the weather, a competitor). It is not made up. |
| «The question was not understood»     | Write it in another way or choose it by hand.                                     |
| «This took too long»                  | The query passed its time limit (`REPORTS.TIMEOUT_MS`). Try a shorter period.     |
| «Only yours» next to the dates        | This person reads only their own rows of that data.                               |

## In the chat

When the chat may use the app, «how many credits did each person use this month?» answers in words **with the chart under the answer**,
to download it or **Save in a report**. The conversation keeps the query, not the numbers: opened another day, or by a person with
fewer permissions, it is asked again and shows only what that person may read.

## The drawings

- The answer decides its shape: without groups it is a **number** (with the one of the period before), by date a **line**, by anything
  else **bars**, and a list of rows a **table**. It can be changed by hand.
- One axis, always from 0, with round numbers. Never two scales in one chart, and amounts in two currencies are never added.
- Up to 12 bars and 5 lines; the rest is in the table, and the chart says how many. The five colors (`--chart-1` to
  `--chart-5` in `src/styles/tokens.css`) were chosen so that people who do not tell some colors apart can read them, in the light
  and the dark theme. A chart with only one line uses the color of the brand.
- **Accessible**: the arrows go from one value to the next, each with its name and its exact value, and **See it as a table** has the same
  numbers.

> **The choice of library.** None: they are SVG and CSS written in the repository, as in the [business panel](business-metrics.md).
> There are four simple shapes, and the same choices draw the PDF and the PowerPoint in the backend, so a file looks like
> the page.

## Which one do I choose?

- **A report or the business panel?** [`/platform/metrics`](business-metrics.md) is for who runs the app: MRR, churn. The reports
  are for the customers of the app, each one with their data. The super admin has both; the report
  «The platform» shows while they have no company open.
- **Mine or of the company?** Begin with yours. When it is useful for others, **Make a copy** and choose who sees it: yours stays private, and the
  one of the company is changed by who manages them.
- **The period of each chart or one for all?** Of each chart, for a panel with «this month» next to «the last 12 months». One for
  all, to look at a month in particular without changing anything.
- **«The last…» or «Between two days»?** The last ones, for a chart that is always up to date («the last 90 days»). Two days, for something
  that already ended: a campaign, a quarter. How it is **split** (by day, week, month or year) is chosen apart: 90 days by week are 13 points.
- **Excel or CSV?** Excel, to open it: numbers are numbers and dates are dates. CSV, to load it into another program.
- **With or without the AI?** Both. `AI.FEATURES.REPORTS` turns off only the questions in words; the reports stay.

## What the template lets you turn off

| You turn off…                   | What disappears                                                                 |
| ------------------------------- | ------------------------------------------------------------------------------- |
| module `reports`                | The entry, the pages, the downloads (404) and the charts of the chat            |
| the piece `AI.FEATURES.REPORTS` | The box «What do you want to see?» and the charts of the chat; by hand it works |
| the permission `report.use`     | All of it for that role                                                         |
| the permission `report.manage`  | Making reports for the company; each person keeps theirs                        |

## Where to look in the code

`src/features/reports`: `rules.ts` (what the pages share), `query-rules.ts` (a query by hand), `chart-rules.ts` (what a chart draws),
`dal/` (the calls), `actions/` (what the browser may ask), `download-handler.ts` (the files) and `components/`. Another
feature uses only `index.ts` (`ReportCard`, for the chat) or `server.ts` (the pages). Tests: next to each file,
`e2e/reports.spec.ts`, and the mock in `e2e/mock-backend/reports.ts`, which answers each query for real over a few rows.
