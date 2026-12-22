# Files and imports: the upload tray, the "Import" button and the storage

People upload files all the time: a logo, a document for the AI, a list of customers. This web has **no "Files" page for
people**. Instead, a small **tray in a corner** shows each file while it goes up, and closes by itself when everything is up.
A list that can take many rows at once has an **Import** button that adds them from a CSV file in four steps. The super admin has
one page more, **Files**, with the space in use and the limits.

> **Is this how the others do it?** Yes. Google Drive and Dropbox show the same kind of tray in a corner while files upload, with
> pause and cancel. HubSpot, Mailchimp and Shopify import contacts, customers or products from a CSV in the same steps: choose the
> file, match the columns, see the errors, import. Here nothing is saved until the last step, and the rows with errors come back as a
> file to fix.

## Who sees what

| Who                                | What they see                                                                                                                  |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **Anyone signed in**               | The tray, while one of their files goes up. The **Import** button on a list they may fill, when the app has an importer for it |
| **A company admin (or the owner)** | The same. Their imports and their files are of their company only: they never see those of another company                     |
| **A member of a company**          | The same as anyone: only the files and imports they started                                                                    |
| **The super admin**                | Also **Platform** → **Operations** → **Files**: the space of the whole platform, who uses the most, and the limits             |

It works the same in an app with companies (B2B, like Slack or Notion) and in one without (B2C, like Canva for one person): without
companies, each file and each import is simply of the person.

## When it shows, and when not

Everything here needs the module **uploads** on (`docs/en/modules/uploads.md` of the backend). The **Import** button also needs the
module **queue** (the import runs in the background) and an **importer** for that list. With the module off nothing shows: no tray, no
button, no **Files** in the menu, and `/platform/files` answers "not found".

> **Which do I choose?** Turn **uploads** on when people upload anything bigger than a picture: documents for the AI, files of a
> project, lists to import. Leave it off in an app where nobody uploads: there is nothing to show.

## The tray

The tray opens by itself in the bottom corner when a file starts to go up. For each file it shows its name, a bar with how far it is
(«2.1 MB of 8 MB») and what the person can do:

| Button              | What it does                                                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **Pause**           | Stops the file where it is. The server keeps what already arrived                                                                     |
| **Resume**          | Goes on from where it stopped, not from the start                                                                                     |
| **Cancel**          | Asks first («Cancel this upload?»). Then what already arrived is deleted                                                              |
| **Choose the file** | After a reload: the page cannot read a file by itself again, so the person chooses the same file and it goes on from where it stopped |
| **Close**           | Takes a failed upload out of the tray                                                                                                 |

- **It survives a reload.** An unfinished upload stays in the tray after the page loads again, saying «The page was reloaded. Choose
  this file again to continue where it stopped.» If the person chooses another file, the tray says so and waits for the right one.
- **It closes by itself** a few seconds after everything is up. The arrow at the top hides it and shows it again.
- **Leaving the page while a file goes up** asks the browser to confirm, so nobody loses an upload by mistake.
- **The other uploads of the app report here too.** The logo of the brand and the files of the AI show in the tray while they go up
  (those have no pause: they are small and go in one piece).
- **Errors say what to do**: «This file is bigger than your plan allows. Choose a smaller file.», «This upload expired. Upload the
  file again.», «The upload stopped. Check your connection and upload the file again.» A file that arrived but could not be used
  (empty, or not really a PDF) never blames the connection: «The file arrived but could not be used. The page where you added it
  says why.» An import refuses an empty file before sending it. A file of the AI of up to 20 MB goes up whole.

How it travels: the file goes up in parts of at most 4 MB through the web (`PATCH /uploads/files/{id}`), never straight from the
browser to the backend, so the key of the session never reaches the browser. If the connection drops, the upload pauses instead of
failing.

## Import: four steps

A list with an importer shows **Import** next to its title. In this template, **Platform** → **Users** has one when the backend has an
importer called `users`. The button opens a side window with four steps:

1. **File.** The person chooses a CSV file or drops it there. It goes up in the tray. A file that is not CSV, or too big, says so.
   Who has no file yet uses **Download a template**: an empty file with the right columns, named as on the screen. **Is your list in Excel or
   Google Sheets?** says how to save it as CSV. The CSV of Excel in any language works, with commas or semicolons.
2. **Columns.** Each field of the importer has a list with the columns of the file. The ones with the same name (or another known
   name: «Mail» for «Email») are already chosen. A required field without a column says «Choose a column for this field.» and the
   next step waits. Two fields on the same column get a warning. **Do not import** leaves an optional field out.
3. **Check.** Nothing is saved yet. It says «120 rows are ready. 3 rows have errors.» and lists the rows with errors with why
   («Row 4: The email is not valid.»). With a very big file, it checks the first rows (1,000 by default) and says so.
4. **Import.** It runs in the background: the person can close the window and follow it in **My tasks**
   ([background tasks](background-tasks.md)). At the end: «120 added, 3 with errors.» and **Download the rows with errors**: a CSV with
   those rows as they were, and one more column that says what is wrong. The person fixes them and imports that file again.

> **Example in a CRM (B2B).** The admin of a company brings 500 customers from a spreadsheet: chooses the file, sees that «Mail» went to
> **Email** by itself, checks, imports 497, downloads the 3 with errors, fixes them and imports them again. A member of the same company
> sees the import button only if their role may add customers.

### Adding an importer to another list

An importer is registered in the backend, with its fields, their labels and which ones are required (see
`docs/en/modules/uploads.md` of the backend). In the web, the page of the list puts the button in its header:

```tsx
import { ImportAction } from "@/features/imports/server";

<PageHeader title={t("title")} actions={<ImportAction importer="customers" />} />;
```

`ImportAction` draws nothing when the modules are off or the backend has no importer with that name, so it is safe to add.

## Files (super admin)

**Platform** → **Operations** → **Files** (`/platform/files`), with the permission `upload.storage`:

- **Space in use**, **Files kept** and **Uploads in progress**, with where the files are kept (this server or cloud storage).
- **Who uses the most**: the companies whose files take the most space (the people, in an app without companies).
- **Limits**: the largest file when the plan says nothing (and, under **Technical details**, the size of each part and from what size files go in parts), after how long an
  unfinished upload is deleted, how many rows the check reads and how many rows with errors are kept.
- **Largest file per plan**: each plan can allow a bigger file; a plan without its own limit uses the general one.

The limits are set in the configuration of the backend (`UPLOADS.*` in `docs/en/CONFIGURATION.md`); this page only shows them.

## For developers

| Part                               | Where                                                                                                       |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| The tray, its store and its engine | `src/features/uploads` (`UploadTray`, `startUpload`, `trackUpload`, `trackFetch`)                           |
| The bytes of a part                | `src/app/(shell)/uploads/files/[id]/route.ts` (`PATCH`)                                                     |
| Files of the super admin           | `src/features/uploads/pages.tsx`, `/platform/files`                                                         |
| The four steps                     | `src/features/imports` (`ImportAction`, `ImportSheet`)                                                      |
| The rows with errors               | `src/app/(shell)/imports/[id]/errors/route.ts` (`GET`, a file route: its link carries the mark of the page) |

Another screen that uploads with `fetch` reports to the tray with `trackFetch(file, fetch(...))`; one that has its own progress uses
`trackUpload(file)` and calls `progress()` and `finish()`.

Endpoints of the backend: `GET /uploads/settings`, `POST /uploads/files` and `PATCH /uploads/files/{id}` (tus), `POST
/uploads/{id}/pause|resume|cancel`, `GET /uploads/storage`, `GET /imports/importers/{name}`, `POST /imports/preview`, `POST /imports`,
`GET /imports/{id}`, `GET /imports/{id}/errors.csv`.
