# Background tasks: "My tasks" and the tasks of the platform

Some work takes longer than a click: importing 5,000 rows, sending an email to every member, calling a webhook. The app does it in the
**background**, so the person can keep working or close the page. Two pages show that work, in words:

- **My tasks** (`/tasks`), for everyone: what **I** asked the app to do, and how it went.
- **Background tasks** (`/platform/jobs`), for the super admin: every task of the platform, with **Retry** and **Cancel**.

> **Is this how the others do it?** Yes. Shopify shows imports and exports in progress with their result, Notion and Google Takeout
> tell you when a big export is ready, and Stripe or GitHub show the deliveries of a webhook with a retry button for the ones that
> failed. Here the person sees only their own tasks, in plain words; the technical side is for the super admin, folded.

## The four states

Every task is in one of these states, with the same words and colors everywhere:

| State       | What it means for the person                                                                                               |
| ----------- | -------------------------------------------------------------------------------------------------------------------------- |
| **Waiting** | In line. It starts by itself in a moment. If it failed once, it says «It failed and will try again by itself in a moment.» |
| **Working** | Running now. The page updates by itself every few seconds                                                                  |
| **Done**    | It ended. An import says what it gave: «120 added, 3 with errors.», with **Download the rows with errors**                 |
| **Failed**  | It could not finish, with a reason the person can act on: «The file has no rows. Check that it is the right file.»         |

A task the super admin canceled shows **Canceled**. An import that fails as a whole (it could not read the file, for example) counts
as **Failed**, not **Done**, even though the queue finished its work.

## Who sees what

| Who                                            | My tasks                                                    | Background tasks                                |
| ---------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------- |
| **A member of a company**                      | Only the tasks they started, in the company they are in now | No                                              |
| **A company admin (or the owner)**             | The same: their own tasks, in this company                  | **Never**: the platform is not theirs           |
| **A person in an app without companies (B2C)** | Their own tasks                                             | No                                              |
| **The super admin**                            | Their own tasks                                             | Every task of every company and of the platform |

> **Why does a company admin not see the tasks of the platform?** Those tasks mix every company: emails, webhooks and imports of
> others. A company admin sees what their own people started through the screens of their company (an import shows its result where it
> was started); the queue of the whole platform belongs to whoever runs the platform. It is the same split as in Slack or Shopify: the
> admin of a workspace or store never sees the servers of the platform.

## My tasks

In the menu of the app, **My tasks**, when the module **queue** is on. It lists the newest first, 20 per page:

- Each line: what it is («Import: customers.csv»), its state, its result or its reason, and when.
- The chips at the top filter by state: **All**, **Waiting**, **Working**, **Done**, **Failed**.
- With nothing yet, the page says what it is for («When you import a file, it shows here while it works and when it ends.») with one
  button to go back to the start.
- Only tasks a person started show here, like an import. The work the platform does by itself (sending an email, calling a
  webhook) never shows: it is not something the person asked for.

## Background tasks (super admin)

**Platform** → **Operations** → **Background tasks**, with the permission `job.get_all`:

- Every task of the platform, newest first, with the same state filter.
- **Started by** says who and where: «Started by [person] in [company]», or «Started by the platform» for the work of the system. A
  task of the system has no title: its type is written in words («Webhook deliver»).
- **Retry** (with `job.update`): on a task that failed. It goes back to **Waiting** and runs again.
- **Cancel** (with `job.update`): on a task that has not started. It asks first («Cancel this task? It will not run. This cannot be
  undone.»).
- **Technical details**, folded under each task: its type, its queue, the attempts («3 of 5») and the last error. That is where the
  technical words live; the line itself stays in plain words.

## How it is turned on

The module **queue** of the backend runs the tasks (`docs/en/modules/queue-and-jobs.md` of the backend). With it off, neither page
exists: no menu entry, and `/tasks` and `/platform/jobs` answer "not found". An import also needs the module **uploads** (see
[files and imports](files-and-imports.md)).

> **Which do I choose?** Keep **queue** on in almost every SaaS: imports, emails and webhooks need it. Turn it off only in a very small
> app that sends nothing and imports nothing.

## For developers

| Part             | Where                                                                            |
| ---------------- | -------------------------------------------------------------------------------- |
| Both pages       | `src/features/jobs/pages.tsx` (`MyTasksPage`, `BackgroundTasksPage`)             |
| A line of a task | `src/features/jobs/components/task-line.tsx`; the admin line adds `job-line.tsx` |
| States, filters  | `src/features/jobs/rules.ts`                                                     |
| Retry and cancel | `src/features/jobs/actions/jobs.ts`                                              |

Endpoints of the backend: `GET /me/jobs?state=&page=&size=` (the tasks of the person, in words), `GET /jobs?state=` (every job, the
super admin), `POST /jobs/{id}/retry`, `POST /jobs/{id}/cancel`. A new kind of task shows in **My tasks** when the backend enqueues it
with who started it (`startedBy`) and a title; see the backend doc.
