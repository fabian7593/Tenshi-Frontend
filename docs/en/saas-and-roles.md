# SaaS shapes, companies and roles

What the web follows when the product is a SaaS: which kind of SaaS it is, how one account relates to many companies,
the ladder of roles, roles per company, seats, and how errors reach a person. The full design is in
[`specs/110-saas-shapes-and-roles.md`](../../specs/110-saas-shapes-and-roles.md).

> **Status.** The backend part is ready (Tenshi 2.1: companies, roles and the platform console). Phases 2a.1 (bases and companies), 2a.2 (members, invitations,
> seats and the hand-over of the company), 2a.3 (the roles of the company) and 2a.4 (the console of the super admin for
> companies) are done: the screens are below. Then come 2b to 2d (billing) and 2e (branding and agency). Each phase
> updates this page with its screens.

## Screens of phase 2a.1

| Screen                | Where                                         | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Create your company   | `/welcome`                                    | One step for an account with no company. The invitations that wait for the account sit above the form: the one opened from an email link (its token waits in a cookie) and the list of `GET /me/invitations` (company, who invited, role, when it expires, and a Join button that calls `POST /me/invitations/{id}/accept`, enters the company and goes to the start page). When the account may not create companies it says it waits for an invitation.                                                                                                                                                                           |
| Link of an invitation | `/accept-invitation/<token>`, then `/welcome` | Says it before asking for anything: "You were invited to Café Norte", the role, and with which account to sign in (`n***@example.com`). An expired, used or canceled link says so and what to do. Whoever is signed in with another account gets **Use another account** instead of Join. After signing in the person comes back here, also when they already work in another company.                                                                                                                                                                                                                                              |
| Company switcher      | top bar (a bottom sheet on a phone)           | Companies with the role in each (its name, as the company calls it; never a code such as `org_owner`), the current one marked, "New company" (or a notice when the limit is reached), and "All companies" for who holds `organization.get_all`. From **7 options** (companies plus client spaces) a **search field** opens at the top (accents and capitals do not count; Down goes to the results, Enter picks the first one, Esc closes) with "No company matches" when nothing fits, and **See all companies** at the bottom goes to `/account/companies`. This is how Slack and Vercel do it. Fewer than 7: no search, no link. |
| Companies tab         | `/account/companies` (Account)                | Multi-tenant apps only (a 404 otherwise), between Connected and Notifications. **Your companies** (the list of the switcher: role, the current one marked, **Enter** on the others; from 7 companies it has a search, and from 21 it pages 20 at a time, all in the browser because the list arrives whole) and **Pending invitations** (the same list and action as the welcome screen; without any, one short line). The tab carries the number of pending invitations with an accessible name. The entry of the switcher goes to `/account/companies#invitations`.                                                               |
| Company settings      | `/org/settings`                               | Two sections, one below the other: **General** (rename) and **Danger zone** (leave, close). Not tabs: the company page already has its tabs on top. The Danger zone sits below a line, with a red heading and a warning, so it does not look like part of General. No branding yet.                                                                                                                                                                                                                                                                                                                                                 |
| Close a company       | Danger zone                                   | Cards with icons: what closing does (`close_preview`: the date, that charges stop, who loses access, the credits that are lost as a warning, that the data is kept) beside a card in line where the name is typed. It schedules the closing for the last paid day or closes at once. A scheduled closing shows as a card with the days left and Undo.                                                                                                                                                                                                                                                                               |
| Closing banner        | every company page                            | Shown to every member while a closing is scheduled (the date comes in `/me/context`, `organization.closes_at`). Only who holds `organization.close` gets the Undo button.                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Leave a company       | Danger zone                                   | Any member. The last owner gets `last_owner` and must hand the ownership over first (Members, row menu, Hand the company over). Leaving ends the sessions there: the person signs in again.                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| All companies         | `/platform/organizations`                     | The console of the platform for companies (2a.4, below).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

Notes. The backend takes only a `name` for a company (no slug). The list of invitations of an account (`GET /me/invitations`)
is only filled when the email of the account is proven; otherwise it is empty and the link of the invitation email
(`/accept-invitation/<token>`) is the way in: it keeps the token in a cookie and goes to `/welcome`, where the card names
the company (`POST /public/invitation`). The web never compares role codes: whether it may create a company, and why not
(`create_organization_denied`: `organization_limit` or `creation_not_allowed`), comes from `/me/context`.

An account with no company (a new account, or a person of the platform with the role of new accounts) reaches its whole
Account: profile, security and two-step sign-in, sessions, preferences, privacy and deleting the account. On top of each
account page a notice offers **Create your company** (or **See my invitations** when it may not create one), both going to
`/welcome`. Every other page of the app sends it to `/welcome`; the menu shows only its account. The pages decide it
(`requireContext`, like the gate of the terms), never the layout of the shell, which is not drawn again from page to page.

## Screens of phase 2a.2

The company area is `/org`, with tabs **Members**, **Invitations**, **Roles** (2a.3, below) and **Settings**. Each tab
appears only for who holds its permission (`organization.member_read`, `organization.invite`, `organization.role_manage`;
Settings for any member of a company). `/org` goes to
the first tab the person can open. The menu has **one** entry, **Company**, lit on every tab; the tabs are not menu
entries (they are declared with `parent: "org.home"`, see `specs/030-roles-and-navigation.md`), but the command palette
still lists them and each one still closes its page to whoever lacks its permission. Nothing of this exists in `single` or `personal` mode: the routes answer 404 and the
menu has no entry. Nobody has to hold a role called "admin": the screens use only the roles the company really has, the
level of the person and the permissions of `/me/context`.

| Screen                | Where                 | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Members               | `/org/members`        | The seats meter with **Invite** on top, then a table with search, sort (name, email, member since), a filter by role and pages. The row of the person says "You". Who holds `organization.member_manage` gets a menu per row.                                                                                                                                                                                                                                                                                                                        |
| Change role           | row menu              | Offers only the roles the company has, that can be assigned and that sit below the person (`GET /organization_role/get_all` already lists only those below, plus their own). It sends `PUT /organization_member/edit?id=` with the `role_code`. A role at or above the person never shows; if the backend still refuses, the error text of the reason is shown.                                                                                                                                                                                      |
| Suspend, Reactivate   | row menu              | **Suspend** asks first and sends `PUT /organization_member/edit?id=` with `status: suspended`: the person cannot enter this company, their role and their work stay, and their seat is free. **Reactivate** brings them back (it needs a free seat). Pick it over Remove for a leave of absence.                                                                                                                                                                                                                                                     |
| Remove                | row menu              | Asks first (`DELETE /organization_member/delete?id=`). The owner row has no menu, and nobody removes themselves (they use Leave in Settings).                                                                                                                                                                                                                                                                                                                                                                                                        |
| Hand the company over | row menu              | Only the owner, to another active member (`organization.transfer`). A window explains the effect, lets the owner pick **the role they keep afterwards** (`previous_owner_role`; "Let the system choose" sends nothing) and asks to type the company name. After it the old owner's session in that company ends, so the web goes to sign-in with a notice, then they enter again with the new role.                                                                                                                                                  |
| Seats meter           | top of Members        | "N of M seats", split into members and invitations waiting, with a striped bar. Seats come from the `members` metric of `GET /me/usage`. On the last seat it warns; when full, **Invite** is disabled with the reason. With no limit it says how many are in use. A `402 seats_limit` from the backend shows the text of the web, never the backend text.                                                                                                                                                                                            |
| Invitations           | `/org/invitations`    | The form (email, a role below the person and **how to invite**: **By email**, the default, or **Copy a link**; the button says "Send invitation" or "Create link") and the table of the invitations of the company with their state: **Pending**, **Accepted**, **Expired**, **Canceled**. Pending ones can be sent again by **Resend email**, or get a **New link** that only makes the link and shows it (both are `POST /organization_invitation/{id}/resend`, with `send_email` true or false), or be canceled (`DELETE`, after a confirmation). |
| Invitation link       | after invite / resend | With **Copy a link** (or **New link** in the list) the link (`accept_url`) appears big with **Copy link** and the line "Share it yourself. For safety it is shown only now; if you lose it, create a new one from the list." With **By email** it says "Invitation sent to {email}" and keeps the link in a fold-away detail ("Prefer to copy the link?"). The backend keeps only a hash of the link, so it can be shown once, the same as a token on GitHub or Stripe; later you create a new one.                                                  |
| Only you are here     | `/org/members`        | When the person is alone, a card with the invite form, so the first teammate takes one step.                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

Notes.

- Each member shows first name, last name and email. If the person has no name, the email takes its place. If the account
  was deleted, the row says **Deleted account**. An id is never shown.
- The server does the search, the order and the pages. The page asks for one page at a time, so a company with thousands
  of people stays fast. The search looks in first name, last name and email. You can order by name, email and member
  since. There is no order by role, because the server orders by role code, not by the name you read.
- Example: with 64 people and 25 per page, page 2 shows people 26 to 50. Type `sol` in the search and the server answers
  with only the people who match, with the right total.
- The invitations table has the column **Invited by**, with the name of the person who sent it. It is empty when there
  is none.
- A person without `member_manage` sees the list but no menu. Without `member_read` the tab does not exist and the route
  shows the no-access page.
- **People join a company by invitation only.** The web has no "add an existing account" button, on purpose. Adding
  someone without an invitation skips their consent, shows their name and email to the company, and tells whether an
  email has an account. Public SaaS products (GitHub, Slack, Notion, Linear, Stripe) only invite. So the backend route
  `POST /organization_member/add` is off by default (`TENANCY.MEMBERS_DIRECT_ADD = false`, it answers `404`), and the
  platform console (2a.4) does not offer it either: support enters the company as support, resends the invitation or
  copies its link.
- **Which one do I pick?** A public SaaS (people sign up on their own): keep the switch off and invite. An internal tool
  where the company creates the accounts of its staff: the backend may turn it on (`saas.members_direct_add` in
  `/app/capabilities` says so), and the screen for it is yours to add.

## Screens of phase 2a.3: the roles of the company

A fourth tab, **Roles**, joins the company page: **Members, Invitations, Roles, Settings**. It exists only when all of
this is true, and otherwise there is no tab, no page (`/org/roles` answers 404 or "no access") and no entry in the
command palette:

- the app is multi-company (`single` and `personal` have none of it);
- the person works in a company;
- the app lets each company edit its roles (`TENANCY.ORG_CUSTOM_ROLES`, `org_custom_roles` in
  `/app/capabilities`);
- the person holds `organization.role_manage` (by default only the owner).

| Screen               | Where                                 | What it does                                                                                                                                                                                                                                   |
| -------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The ladder           | `/org/roles`                          | A table of the roles of the company, the highest first: **Role**, **Above** (the roles it can manage, by name), **Type**, **People** and **Permissions**. On a phone and a tablet each row is a card. **New role** is on top.                  |
| The editor           | `/org/roles/new`, `/org/roles/[code]` | A full page: name, description, its **place among the roles**, and the permissions grouped by module, one switch each. A bar at the bottom keeps **Save** in reach. The role of the person and the roles at its level or above have no editor. |
| Back to the template | editor of a copy                      | Asks first. The copy of the company goes away and the people who had the role keep it, with what the template gives.                                                                                                                           |
| Delete               | editor of an own role                 | Asks you to type the name of the role. Disabled while people hold it.                                                                                                                                                                          |

**What each person sees.** Nobody sees a role at their level or above: the backend leaves it out of the list and answers
`404` for it, so the web draws nothing there. The role of the person is shown, read-only, with the mark **You**. The
table lists only the roles the company really has. A company may have no admin role, and the screen never assumes one.
The owner sees every role below the owner; a manager with `role_manage` sees the roles below the manager, and its own.

**Template, copy or own role.** The **Type** column says which one each row is:

- **Template**: a role of the platform that the company uses as it is. Its name and permissions are the platform's.
- **Customized**, "Based on Manager": the company's **copy** of a template. It has the level of its template and
  the permissions the company chose. The template and the other companies do not change.
- **Own role**: a role the company made, at a level from 11 to 59 and always below the person who makes it.

**What happens when you edit a template.** A notice at the top of the editor says it before you save: saving makes a
copy of the role for this company, the template of the platform does not change, and from then on the company uses the
copy. Nothing is lost by trying: until you save, nothing was made. The level of a copy cannot change (it keeps the one
of its template); only an own role has a **place among the roles**, chosen in words: "Above Member", "Same level as Support",
"The lowest", always below yours, with the line of who it can manage. The number behind it (11 to 59) is folded under
"Adjust the exact place", for whoever needs room between two roles.

**Why a switch is off.** The permissions are the ones of the company (the `organization` scope), grouped by module,
with the name and the description in your language (a permission without texts shows its key). The roles of the platform
(`/platform/roles`) show the same names, in two parts: **On the platform** (it reaches the whole app, for your team) and
**Inside a company** (it only works inside a company the person belongs to). Their code comes from the name and their place is
chosen in words («Below Read only, above Customer»): nobody types a code or a number. Nobody gives a
permission they do not hold. A permission you do not hold has its switch off, with the line "You do not have it, so you
cannot give it". If the role already has it (someone above you gave it), the switch is on and you may turn it off, but
not back on: the line says "You do not have it: you can take it away, but not give it back", and its reach cannot
change. Taking a permission away is always allowed; the server checks only what is added. A permission you hold only for your own rows (`scope: own`) does not offer "Everything": only
"Only their own". The list and these limits come from `GET /organization_role/permissions` (`can_give`: `all`, `own` or
`null`), the same rule the server applies when you save, so the screen and the server agree. Hiding and disabling are a
comfort: the server checks every permission again and its answer is what the person reads.

**Delete.** Only a role of the company's own can be deleted, and only when nobody has it. If people hold it, the
button is off and the editor says how many ("3 people have this role. Give them another role first."). If a pending
invitation still offers it, the server refuses and the editor says people or invitations still use it. A copy of a
template is not deleted: it goes back to the template.

**After saving.** The role selects of **Members** and **Invitations** list the change at once, and a person who holds
the role has the new permissions on their next request, with no new sign-in.

**Which one do I choose?** (a decision per product, in `TENANCY.ORG_CUSTOM_ROLES`)

- **Fixed roles** (`ORG_CUSTOM_ROLES` off). Everyone in every company uses the roles of the platform. Pick it when your
  product is simple and you want support to be easy: a time tracker where every company has "Owner" and "Member" and
  nothing else. There is no Roles tab. The roles already made stay stored and come back if you turn it on again.
- **Each company edits its roles** (`ORG_CUSTOM_ROLES` on). Pick it when companies differ: an agency tool where one
  customer wants a "Client reviewer" who only sees projects and another wants a "Finance" role who sees invoices. The
  owner makes the roles it needs between Member and itself.

Errors on this screen come as codes and the web writes the text: `custom_roles_disabled`, `role_in_use`, `code_taken`,
`not_editable`, `not_customized`, `roles_limit`, `permission_not_held`, `scope_not_held`, `forbidden_level`. The `info`
of the backend never reaches the screen.

## Screens of phase 2a.4: the console of the companies

The super admin runs the companies of the platform from `/platform/organizations`. It exists only in a multi-company
app (`single` and `personal` answer 404) and only for who holds `organization.get_all`; a company admin does not see it,
not even in the switcher. Hiding and disabling are a comfort: the backend checks every call again.

| Screen           | Where                           | What it does                                                                                                                                                                                                                                                      |
| ---------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The list         | `/platform/organizations`       | Search by name, a filter by status (**Active**, **Suspended**, **Closed**), sort, and pages (the server does all of it). Each row: name (a link), plan, status as a badge (a scheduled closing adds "Closing on ..."), members.                                   |
| The detail       | `/platform/organizations/[id]`  | A full page: name, status (a suspended company shows since when and **the reason**), plan, subscription, members and creation date. Buttons per permission and status: **Enter as support**, **Rename**, **Suspend** or **Reactivate**. Closing is below, in red. |
| Rename           | dialog of the detail            | The same form as in Settings, for the company of the page (`PUT /organization/edit?id=`).                                                                                                                                                                         |
| Suspend          | dialog of the detail            | A reason of 3 to 500 characters and one line with what happens: nobody enters, the sessions close, billing pauses and the owner gets an email with the reason. A company that is already suspended answers `already_suspended`.                                   |
| Reactivate       | confirmation of the detail      | One question and one button. The company works again and the days it was suspended are given back to the paid period.                                                                                                                                             |
| Close and undo   | "Closing" section of the detail | The same panel as the owner has in Settings (it is one component): the preview from the backend, the name typed to confirm, and **Undo closing** when it is scheduled. Needs `organization.close`.                                                                |
| Enter as support | dialog of the detail            | A reason is required (3 to 500 characters; the owner can read it). The dialog says the mode (view only, or view and act) and that the visit ends on its own. After it the session switches like the company switcher does and goes to the company.                |

There is **no delete button** (a company is closed, never deleted) and **no "add person" button** (people join by
invitation only; support enters the company instead).

**What a suspended person sees.** They get an email. In **My account > Companies** and on the welcome screen that company
shows **Access suspended**, with an (i) that says someone who runs it suspended the access and the work is kept; it has no
**Enter** (the web asks `GET /me/organizations?on_hold=true`; the switcher never lists it). If the access comes back while
they are signed in, the welcome screen lists their companies with **Enter**. Choosing a company they can no longer enter
(removed, closed) leads to **My account > Companies** with a notice and the list as it is now.

**What a suspended company looks like for its people.** Nobody can enter it. In the switcher and in **My account >
Companies** it shows the mark **Suspended** and cannot be chosen; the owner also reads the reason. If a person was inside
when it was suspended, their next request takes them out (the backend ends the sessions and answers
`organization_suspended` to a token that slipped through) and they sign in again, now into another company. If it was
their only company, they land on the welcome screen, which says **"_The company_ is suspended: nobody can enter it until the
platform reactivates it"** (with the reason for the owner) instead of "waiting for an invitation".

**Support visits.** Support is the super admin working inside a company, with no membership: it takes no seat and is not
in the list of members. It holds the permissions of the owner, with two limits that never change: it cannot hand the
company over (`organization.transfer`) and it cannot close it (`organization.close`).

- **The banner.** On every page of the company, while the visit lasts: "You are in _the company_ as support · view only ·
  ends at 3:40 PM", the reason, and **Leave support**. It cannot be dismissed. The hour is written in the language and
  the time zone of the browser. **Leave support** returns to the console.
- **View only (`read`).** Every button that changes something is off, with the reason "Support mode: view only" (invite,
  change role, remove, rename, roles, close). If a change is forced anyway (an edited request), the backend answers
  `403 support_read_only` and the web shows its own text.
- **View and act (`write`).** The same screens work, except handing the company over and closing it: those buttons are
  off with "Support mode: handing the company over and closing it are not allowed" (`support_not_allowed` if forced).
- **When it ends.** A visit ends with **Leave support**, when its time runs out, when support is turned off, or when the
  person switches company. After the time, the next request answers `401 support_visit_ended`. The platform session
  does not survive the end of a visit (the tokens were the visit's), so the web goes to **sign-in with a notice** and,
  once the person is in, to the console of the companies.
- **What the company sees.** In **Settings > Support visits** (only who holds `organization.update`): who entered (the
  name, never the email), when, for how long, in which mode and the reason. With no visits, the section says what it is for.
  When the project turns support off, the section is not drawn even though the backend still answers (it is history).

**Which one do I choose?** (a decision per product, in `TENANCY.SUPPORT_ACCESS`; `saas.support_access` of
`/app/capabilities` tells the web)

- **`off`.** Nobody of the platform enters a company. Pick it when your customers handle data that not even your own team
  may open: a clinic or a payroll tool. The console still lists, renames, suspends and closes; there is no support
  button, no banner and no visits section.
- **`read`** (the default). Support looks and changes nothing. Pick it for most products: a customer writes "my invoices
  do not load", the agent enters, sees the same screen, and asks the owner to fix it or explains what to do. Nothing can
  be broken by mistake.
- **`write`.** Support acts as the owner, except handing over and closing. Pick it when customers expect you to fix
  things for them: an agency tool where support imports the data of a new client or repairs a wrong role. Every change
  is audited with "via support" and the visit.

The length of a visit is `TENANCY.SUPPORT_SESSION_MINUTES` (60 by default). The backend sends it as
`saas.support_session_minutes` of `/app/capabilities`, so the dialog says the exact minutes before you enter, and the
banner shows the real end hour.

Errors on these screens come as codes and the web writes the text: `organization_suspended`, `already_suspended`,
`not_suspended`, `organization_closed`, `support_read_only`, `support_not_allowed`, `support_visit_ended`,
`not_in_support`. The `info` of the backend never reaches the screen.

## Screens of phase 2g.2: owners, kinds and members in the console

The console of the companies answers the first questions of a support ticket without entering the company: who owns it,
what it is, and who is in it.

| Screen      | Where                          | What changed                                                                                                                                                                                                                       |
| ----------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The list    | `/platform/organizations`      | New columns **Owner** (name and email of the oldest owner, and **+1** when it has more) and **Kind** (**Agency**, **Client of {agency}** or **Standard**). The status says **Paused** for a client space its agency paused.        |
| The filters | `/platform/organizations`      | A filter **Kind** (`?kind=standard`, `agency` or `client`) next to the status. The search finds the name of the company **or the email of an owner**: a ticket usually brings an email.                                            |
| The detail  | `/platform/organizations/[id]` | Owner and kind in the summary, and a new section **Members**: name, email, role, state and since when, oldest first, with its own search, a state filter and pages. It is read only: the platform never changes members from here. |

A client space its agency still owns has **no owner** of its own (the agency owns it), so its row says **No owner**.
A member that the plan paused shows **Paused by the plan** in the console and in the Members tab of the company; it
takes no seat and comes back by itself when the plan grows (see [Back to Free](subscriptions.md#back-to-free)). Inside
the company, **Reactivate** in the row menu brings that person back sooner if there is a free seat; without one the
dialog says so and the plan sheet of the app offers **Change plan**.

Which one do I choose? To find a company from a ticket, search the **email** of the person who wrote (owners match);
use **Kind** to review agencies and their clients together. Showing the owner and the members read only in an admin
console is the industry standard (Vercel, Atlassian and Slack admin consoles do the same): support reads first and
enters only when it must.

## The shape of the SaaS

A shape is a preset of switches, not another code path. The web never decides it: it reads `saas` from
`GET /app/capabilities` and follows it, so a switch changed in the backend shows up without a new build.

| Shape              | For                                            | Backend switches               | What the web shows                                          |
| ------------------ | ---------------------------------------------- | ------------------------------ | ----------------------------------------------------------- |
| `personal`         | one person per account (notes, personal tools) | `MODE=single`                  | Account > Subscription, Credits; no company screens         |
| `team`             | a company with owner, admins and members       | `MODE=multi`, `SEATS`          | the Organization area: members, invitations, roles, billing |
| `team`, solo plans | the same product sold also to one person       | as `team`; the plan has 1 seat | the same screens; the seats meter says 1 of 1               |
| `agency` (2e)      | an agency that runs the spaces of its clients  | as `team` + `SUB_ACCOUNTS`     | later                                                       |

Turning a switch off keeps the data and stops using it; turning it on again brings it back.

## One account, many companies

- **The account is the person; the company is the customer.** Sign-in, 2FA, profile and sessions belong to the
  account. Data, plan, payments and credits belong to the company.
- **Anyone may create their own company**, also while being a member of others, when `can_create_organization` of
  `GET /me/context` is true. The backend checks the platform role, the switch `TENANCY.USERS_CAN_CREATE_ORGANIZATIONS`
  and the limit `TENANCY.MAX_OWNED_ORGANIZATIONS`.
- **No company yet:** `organization` is `null` in `GET /me/context`. The web shows the step "create your company" or
  "waiting for an invitation".
- **Leaving:** `POST /me/organization/leave`. The last owner cannot leave (`last_owner`): they transfer first.
- **One free trial per owner account**, not per company.

## Where am I: the name of the company, always in sight

Somebody who works in two companies must never doubt in which one they are. In a SaaS with companies the app says it in the same
places on every page:

- **Under the logo**, and on top of the phone (also inside **More**): the whole name of the company, never cut, and what it is. It
  does not say twice what is next to it: when the logo already carries the name, only «Client of…» or «Agency» is left, and nothing
  for a company like any other.
- **In the menu**, the section of the company carries its name.
- **In the switcher** of the top bar; a long name is cut there on a phone, and the tooltip has it whole.

| Who                                                 | What they read                                   |
| --------------------------------------------------- | ------------------------------------------------ |
| The owner, in their company                         | Panadería Luna · Company                         |
| A person of the agency, in the agency               | Agencia Horizonte · Agency                       |
| The same person, inside the space of a client       | Café Norte · Client of Agencia Horizonte         |
| A member who works in that client                   | Café Norte · Company (the agency is never named) |
| The super admin, or a person of the platform's team | The platform · The whole app                     |
| A person who has no company yet                     | No company · Create or join one                  |

It is the **real name** of the company. The logo next to it may show another one, when the company or its agency has a brand of its
own. In a SaaS without companies this line does not exist.

## The start page: what can I do here

After signing in, each person lands on the page that is theirs:

| Who                                                                      | Lands on    |
| ------------------------------------------------------------------------ | ----------- |
| The super admin, and the team of the platform (a role without a company) | `/platform` |
| Everybody else: the owner, the admin and the members of a company        | `/app`      |
| Who has no company yet, and needs one                                    | `/welcome`  |

The start page (`/app`, and `/platform` for the platform) is only one for each person: in a SaaS with companies, who runs the
platform does not see a second one in their menu. It says, from top to bottom:

1. **Where they are and with which role**: «You are in Panadería Luna as Support».
2. **The first thing to do**, with one button, only while it is not done:

| Who                   | What it says             | Its button     | It goes away when                |
| --------------------- | ------------------------ | -------------- | -------------------------------- |
| Who has no company    | Start with your company  | Create or join | they enter one                   |
| Who may invite people | Start with your team     | Invite my team | there are two people             |
| Who pays              | Start with your plan     | See the plans  | there is a plan                  |
| Who runs the platform | Start with what you sell | See my plans   | there is one plan in the catalog |

3. **What they can do here**: one card for each page, with a sentence that says what it is for. It uses the same filter as the menu,
   so a card always opens: a member sees the chat and their notifications; «Support» sees the inbox of the customers; the owner
   also sees the team, the plan and the credits.

**For developers.** The steps are one list (`src/features/home/first-step.ts`): put your own there («Create your first project») with
the question that says whether it is done. The cards are `src/features/home/cards.ts`: **the pages of your own modules go first on
their own**, and their sentence is `home.cards.<id of the entry>` in the texts (without it, the card shows only its name).

**Which first step do I choose?** The step after which the person **sees the app be useful**. In a product for teams it is inviting
somebody; in one a person uses alone, creating the first thing. One step, not a list of seven.

## The role ladder

Inside a company:

| Level    | Role                                      | Holds                                                                  |
| -------- | ----------------------------------------- | ---------------------------------------------------------------------- |
| 70       | owner                                     | every permission of the company, always; one per company; not editable |
| 60       | admin (optional)                          | what the owner leaves to it                                            |
| 11 to 59 | roles of the company (manager, editor...) | a part of what their creator holds                                     |
| 10       | member                                    | the default role                                                       |

**Not every company has every role.** Only the owner and the member are needed: the admin is optional, and each
company makes only the roles it needs (an owner, a support role and members is a valid company; the owner is its super
admin). The screens never assume a role exists.

**The golden rule:** nobody acts on a person or a role at their level or above, and nobody gives a permission they do
not hold. The screens follow it, and the backend refuses it anyway.

**What a person sees:** the roles below their level and their own role, never the ones above (an admin does not see
that an owner role exists). The backend leaves them out of the list and answers `404` for them. The roles screen and
its menu item exist only for whoever holds `organization.role_manage`, by default only the owner.

## Member or Client: one role, two names

The role every new person gets (code `client`, level 10) has the same code, permissions and level everywhere. Only the word on screen changes, with the shape of the SaaS:

| Your SaaS               | Example                         | Who holds it                                                     | On screen  | Why                                                                                      |
| ----------------------- | ------------------------------- | ---------------------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------- |
| With companies (B2B)    | An ordering system for bakeries | A person of a bakery's team who takes orders and manages nothing | **Member** | They work inside a company. The customer of the SaaS is the company, and its owner pays. |
| Without companies (B2C) | A recipes app                   | Whoever signs up and uses the app                                | **Client** | They use the SaaS and pay for it themselves. There is no team.                           |

**Why not "Client" inside a company?** Because there "client" already means something else:

- in an agency, a **client** is a company the agency serves (a café that a marketing agency looks after);
- in the chat for your customers, a **client** is your customer's customer: someone who writes on the bakery's site and has no account.

If a person of the agency's team read "Client" next to their name, nobody could tell a person of the team from a company the agency serves. That is why, inside a company, the role is **Member**.

**What never changes:** the code (`client`), its permissions and its level; code compares codes, never names. The super admin, or a company with its own roles, can rename it ("Cashier", "Seller"): from then on it reads as they wrote it.

## Where a person sees their role

Two quiet places, so the frame does not grow:

- **The account menu** (the avatar): under the name and the email, one line, **Owner at _the company_**, **Role: Admin** in a
  single-tenant app, or **Member at _the client_, through _the agency_** inside a client space entered through an agency.
- **My account › Profile**, the card **Your role**: the name in a badge and an (i) that opens, on hover, focus or tap, what the
  role lets the person do. The text is the role's description when it has one (backend 2.1x, `role.description` of
  `/me/context`, translated for the roles Tenshi ships); otherwise the web says it for the four kinds every app has (platform
  owner, admin, company owner, user) and, for a role the project or a company made, that the people who manage the roles chose
  what it can do. A line says who can change it: an administrator, or in a company the people who manage its team.

The role is shown, never used here to decide anything: the menus and the backend already do.

## Roles per company

With `org_custom_roles` on, a company edits **its copy** of a template (the first edit makes it; "reset" goes back to
the template) and makes roles of its own at levels 11 to 59, at most 50. Its members keep their role and simply get the
company's version. The owner gives `organization.role_manage` to the admin if it wants help; the admin then edits only
roles below 60. The backend routes are `/organization_role/get_all`, `get`, `add`, `edit`, `reset` and `delete`.
Why it works this way: ADR 0021 of the backend (`docs/en/adr/0021-roles-per-company.md`); the rule for errors is its
ADR 0022.

## Seats

With `seats` on, the plan limit `members` counts active members **plus pending invitations**. Inviting past it answers
`402` with `reason` `seats_limit` and the numbers (`limit`, `used`, `members`, `invitations`, `plan`,
`upgrade_available`): the screen shows "5 of 10 seats" and offers a plan with more. In a plan paid per person
(`per_seat: true`) the limit is the seats the company bought, and the screen offers **Buy 1 more seat** with its price right
there ([The seats](subscriptions.md#the-seats)).

## Errors a person reads

The backend speaks English for developers (`info`). **The web never shows `info`, nor the name of a field or a
column, to a person.** It reads the stable codes and writes its own text in each language:

- `data.reason` for a rule (`seats_limit`, `last_owner`, `custom_roles_disabled`...): a text of `messages/<language>.json`;
- `data.errors: [{ field, code, params? }]` for a form: the text of the code (`required`, `too_long` with
  `params.max`...) under the field, with the label of the field;
- an unknown code: the generic, friendly error with a way to try again.

See [Architecture](architecture.md) and [Security](security.md).
