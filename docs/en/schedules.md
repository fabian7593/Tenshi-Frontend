# Scheduled: tasks and reports by themselves, `/schedules`

«Every day at 6 PM, sum up what is pending.» «On Mondays, the report of the team in Excel.» The person writes it in their own
words right there, or chooses a [task](ai.md) or a [report](reports.md) they already have. At the time they choose, it is done.

The page exists only where the module **schedules** is on, and only a role with the permission `schedule.use` sees it. The server
does the work, so it runs with the computer of the person turned off and with nobody signed in: see
`docs/en/modules/schedules.md` of the backend.

> **Is this how the others do it?** Yes. ChatGPT and Gemini have scheduled tasks, and Power BI, Looker and Metabase send a report
> on a schedule. The difference here: something that **changes** data never happens by itself, it waits for the person.

## A small example

The owner wants to know every Monday who joined the team.

1. **Scheduled** → **Schedule something**. The window opens ready to write.
2. In **What should it do?** she writes: «Tell me who joined the team this week and what is pending.»
3. **How often** → **Some days of the week** → Monday. **At what time** → 8:00.
4. The last line says it back: «Every Monday · 8:00 AM · Costa Rica (GMT-6) time. It runs by itself, even with the app closed.»
5. **Schedule and run now**. It is saved, and it runs once at that moment, so she sees the result without waiting for Monday: the
   card says **In line**, then **Running**, then **Done** with **Open the conversation**.

From then on, every Monday at 8:00 there is a conversation with the answer and a notice with its link.

## The first time: three steps

With nothing scheduled, the page explains itself in a card, and the button **Schedule something** is there too:

| Step                     | What it says                                                                                                   |
| ------------------------ | -------------------------------------------------------------------------------------------------------------- |
| 1. **Say what**          | Write it in your words, or choose a task or a report                                                           |
| 2. **Choose when**       | Every day, some days or once a month, at the time you want                                                     |
| 3. **It runs by itself** | The server does it at that time, even if nobody has the app open. The result stays here and the person is told |

Under them, **Try one of these** has up to three buttons, with tasks and reports the person already has: one click opens the window
with that one chosen. A task with blanks to fill in is not offered there. Once there is something scheduled, the same three steps are
behind the **(i)** next to «3 of 20».

## The window, field by field

| Field                                             | What it is for                                                                                                                                                                          |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **I write what I want**                           | The way it opens. A box for the question, and **What may it use?** with the same switches of the [chat](ai.md#what-the-ai-uses): files, general knowledge, the web, the app             |
| **A task or a report I already have**             | A list with a search. A task asks for its blanks; a report asks for its **Dates**                                                                                                       |
| **How often**, **At what time**                   | Every day, some days of the week, or once a month. The 31 of a month of 30 days runs on the 30                                                                                          |
| **Tell me by email too**                          | On when the app sends emails. The notice in the app always arrives. A report can bring a **File in the email**: only the link, Excel, PDF or PowerPoint                                 |
| **More options** → **On the clock of**            | A city. It starts with the one of the browser. When it changes its hour in summer, 6 PM is still 6 PM                                                                                   |
| **More options** → **At most, credits each time** | Only for what uses AI. It starts at 50 (`AI.AGENTS.DEFAULT_MAX_CREDITS`) and each time stops there. Left empty, it is saved with that same 50, and the box says it: «Empty: 50 credits» |

- **What you write is kept as a task of yours** (**Tasks** → **Mine**), with its first line as the title. To change the words later, the
  window has **Change it in Tasks**. It needs the permission `ai.create`; without it, only the list of the second option is there.
- **No [brackets]** in what you write: at that time nobody is there to fill them in.
- **The switches show what the company decided.** What it locked has a lock and «Set by your company»; what it turned off is not there.
- The window does not ask between writing and choosing when it was opened from the clock of a task or from **Schedule** on a
  report: that one is already chosen. A report also brings the dates it is being looked at with.

## How does it run if nobody is signed in?

The server does not keep the session or the password of anybody. This is what happens, with Monday at 8:00:

1. Every minute, a job of the server looks for what is due. At 8:00 it finds the one of the owner and puts it in a queue.
2. It reads the owner again: is she still in the company, with which role, with which permissions **now**? Nothing is kept from the day she
   scheduled it. If she may not do it any more, it does not run and the card says why.
3. It asks the question (or the report) as her, inside her company, with her credits and never over the cap.
4. It leaves the conversation or the notice. If she asked for an email, it goes out.

| What if…                                                   | Then                                                                                           |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| The AI wants to **change** something, like invite a person | It stops and waits: **Review and approve**. Nothing changes without her                        |
| The server was stopped at 8:00                             | It runs once when it comes back. After 12 hours it is skipped (`SCHEDULES.LATE_HOURS`)         |
| The time before still waits for her                        | This one is **Skipped**: two do not pile up                                                    |
| It fails three times in a row                              | It is turned off, with a notice (`SCHEDULES.MAX_FAILURES`). What is run by hand does not count |

## What each kind does

|                            | A task of the AI                                            | A report                                           |
| -------------------------- | ----------------------------------------------------------- | -------------------------------------------------- |
| At its time                | The same as opening the card: the question goes to the chat | It is asked again, with the data of that moment    |
| Where the result is        | A conversation of the chat                                  | A notice with its link, and a file if it is wanted |
| What it spends             | Credits, never over **At most, credits each time**          | Nothing: there is no AI in it                      |
| When it wants a **change** | It stops and waits: **Review and approve**                  | It never changes anything                          |

- **Only mine.** Each person schedules for themselves, and nobody else sees it, not even the owner of the company.
- **With the permissions of that day.** If the person lost a permission, the schedule lost it too. Nothing is kept from the day it was
  written.

## The page

- **Each card** says what runs, when, its next time with its city, and how the last one went with what it spent. It has a switch and the
  button **Run now**. Its menu (⋮): **Edit**, **History** and **Delete**.
- **Run now** runs it once at that moment, also when it is turned off. Its next time stays the same, and the card follows it until it
  ends. The history marks it **Run by hand**.
- **The switch** turns it off without losing it. Turned on again, it goes on from its next time.
- **Schedule something** opens the window. At the maximum of each person («20 of 20») the button is not there: delete one to add another.
- **History** has the last 30 times, each at the hour of your own clock (the next time keeps the one of its city, which it names). They are kept 90 days (`SCHEDULES.HISTORY_DAYS`).
- **Delete** asks first. What it loses is its history; the task, the report and the conversations it left stay.

| The last time says…                     | It means                                                                              |
| --------------------------------------- | ------------------------------------------------------------------------------------- |
| **In line**, **Running**                | It is being done now. The page follows it by itself                                   |
| **Done**                                | The result is one click away                                                          |
| **Waiting for you**                     | It wants to change something in the app: open it and approve or refuse                |
| **It could not run**                    | The reason is next to it: no credits left, the cap of each time, the rules of the AI… |
| **Skipped**                             | It did not start: the one before still waits, or the server was stopped at that hour  |
| **It failed several times, turned off** | Three in a row turn it off with a notice. Fix it and turn it on again                 |

## The links of the emails: `/open`

A person may be in several companies, and a link belongs to one. `/open?company=<id>&to=<page>` solves it:

- Already in that company: the page opens at once.
- In another one: it says whose it is, and a button changes company and opens it. **A link never changes the company by itself**, because
  the other tabs would change with it.
- Without a session: signing in first, and then the same page.
- `to` only opens pages of this web (`RETURN_TO_PREFIXES` in `src/lib/security/return-to.ts`). An address of another site goes to the home page.

A page of your own that an email links to needs its first part in that list.

## What each SaaS chooses

| You want…                            | You set (in the backend)                       | Good for…                                       |
| ------------------------------------ | ---------------------------------------------- | ----------------------------------------------- |
| Both                                 | `MODULES.schedules: true`                      | An app with AI and reports                      |
| Only reports, without AI             | `MODULES.schedules: true`, `MODULES.ai: false` | A product that does not sell AI yet             |
| That the data never leaves in a file | `SCHEDULES.EMAIL_FILES: false`                 | Clinics, banks: the email has only the link     |
| A limit for each person              | `SCHEDULES.MAX_PERSON` (20 by default)         | Any: the page says «3 of 20»                    |
| Nothing by itself                    | `MODULES.schedules: false`                     | The menu, the clocks and the page are not there |

## Which one do I choose?

- **A task or a report?** A report, when you want numbers: it is free and always exact. A task, when you want words: a summary, a
  draft, something to decide.
- **Write it or choose one I have?** Write it, the first time: it is the quickest. Choose one when you already use it by hand and like
  what it answers.
- **Schedule or Schedule and run now?** **Schedule and run now**, the first time: you see the result today and correct it before it
  repeats. It spends the credits of one time. **Schedule**, when it is about a moment that has not come, like the close of the month.
- **What cap of credits?** Run it once with **Run now** and look at what it used in the history. A little more than that is a good cap.
- **A file or only the link?** The link is always up to date and asks for the session. A file is for who has to send it on, and it is
  a photo of that moment.
- **Which period for a report every Monday?** «Last week». «The last 7 days» is for one that arrives any day.

## Where to look in the code

| What                                                         | Where                                                                                                                   |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| The rules: the draft, what is missing, how the days are said | `src/features/schedules/rules.ts`                                                                                       |
| The window, and what it asks                                 | `schedule-dialog.tsx`, `what-fields.tsx`, `when-fields.tsx`, `more-options.tsx` of `src/features/schedules/components/` |
| The three steps and the **(i)**                              | `src/features/schedules/components/how-it-works.tsx`                                                                    |
| The cards and the history                                    | `schedule-card.tsx`, `run-line.tsx`, `runs-dialog.tsx` of the same folder                                               |
| The door of the links                                        | `src/features/organizations/open-page.tsx`                                                                              |
| The tests in the browser                                     | `e2e/schedules.spec.ts`, with `e2e/mock-backend/schedules.ts`                                                           |
