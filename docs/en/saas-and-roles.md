# SaaS shapes, companies and roles

What the web follows when the product is a SaaS: which kind of SaaS it is, how one account relates to many companies,
the ladder of roles, roles per company, seats, and how errors reach a person. The full design is in
[`specs/110-saas-shapes-and-roles.md`](../../specs/110-saas-shapes-and-roles.md).

> **Status.** The backend part is ready (Tenshi 2.1j). Phases 2a.1 (bases and companies), 2a.2 (members, invitations,
> seats and the hand-over of the company) and 2a.3 (the roles of the company) are done: the screens are below. The
> console of the super admin (2a.4) comes next, then 2b to 2d (billing), and 2e (branding and agency). Each phase updates
> this page with its screens.

## Screens of phase 2a.1

| Screen              | Where                               | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Create your company | `/welcome`                          | One step for an account with no company. The invitations that wait for the account sit above the form: the one opened from an email link (its token waits in a cookie) and the list of `GET /me/invitations` (company, who invited, role, when it expires, and a Join button that calls `POST /me/invitations/{id}/accept`, enters the company and goes to the start page). When the account may not create companies it says it waits for an invitation. |
| Company switcher    | top bar (a bottom sheet on a phone) | Companies with the role in each, the current one marked, "New company" (or a notice when the limit is reached), and "All companies" for who holds `organization.get_all`.                                                                                                                                                                                                                                                                                 |
| Companies tab       | `/account/companies` (Account)      | Multi-tenant apps only (a 404 otherwise), between Connected and Notifications. **Your companies** (the list of the switcher: role, the current one marked, **Enter** on the others) and **Pending invitations** (the same list and action as the welcome screen; without any, one short line). The tab carries the number of pending invitations with an accessible name. The entry of the switcher goes to `/account/companies#invitations`.             |
| Company settings    | `/org/settings`                     | Two sections, one below the other: **General** (rename) and **Danger zone** (leave, close). Not tabs: the company page already has its tabs on top. The Danger zone sits below a line, with a red heading and a warning, so it does not look like part of General. No branding yet.                                                                                                                                                                       |
| Close a company     | Danger zone                         | Cards with icons: what closing does (`close_preview`: the date, that charges stop, who loses access, the credits that are lost as a warning, that the data is kept) beside a card in line where the name is typed. It schedules the closing for the last paid day or closes at once. A scheduled closing shows as a card with the days left and Undo.                                                                                                     |
| Closing banner      | every company page                  | Shown to every member while a closing is scheduled (the date comes in `/me/context`, `organization.closes_at`). Only who holds `organization.close` gets the Undo button.                                                                                                                                                                                                                                                                                 |
| Leave a company     | Danger zone                         | Any member. The last owner gets `last_owner` and must hand the ownership over first (Members, row menu, Hand the company over). Leaving ends the sessions there: the person signs in again.                                                                                                                                                                                                                                                               |
| All companies       | `/platform/organizations`           | Generated list of every company of the platform.                                                                                                                                                                                                                                                                                                                                                                                                          |

Notes. The backend takes only a `name` for a company (no slug). The list of invitations of an account (`GET /me/invitations`)
is only filled when the email of the account is proven; otherwise it is empty and the link of the invitation email
(`/accept-invitation/<token>`) is the way in: it keeps the token in a cookie and goes to `/welcome`, where the card does not
show the company name. The web never compares role codes: whether it may create a company, and why not
(`create_organization_denied`: `organization_limit` or `creation_not_allowed`), comes from `/me/context`.

## Screens of phase 2a.2

The company area is `/org`, with tabs **Members**, **Invitations**, **Roles** (2a.3, below) and **Settings**. Each tab
appears only for who holds its permission (`organization.member_read`, `organization.invite`, `organization.role_manage`;
Settings for any member of a company). `/org` goes to
the first tab the person can open. The menu has **one** entry, **Company**, lit on every tab; the tabs are not menu
entries (they are declared with `parent: "org.home"`, see `specs/030-roles-and-navigation.md`), but the command palette
still lists them and each one still closes its page to whoever lacks its permission. Nothing of this exists in `single` or `personal` mode: the routes answer 404 and the
menu has no entry. Nobody has to hold a role called "admin": the screens use only the roles the company really has, the
level of the person and the permissions of `/me/context`.

| Screen                | Where                 | What it does                                                                                                                                                                                                                                                                                                                                                                                        |
| --------------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Members               | `/org/members`        | The seats meter with **Invite** on top, then a table with search, sort (name, email, member since), a filter by role and pages. The row of the person says "You". Who holds `organization.member_manage` gets a menu per row.                                                                                                                                                                       |
| Change role           | row menu              | Offers only the roles the company has, that can be assigned and that sit below the person (`GET /organization_role/get_all` already lists only those below, plus their own). It sends `PUT /organization_member/edit?id=` with the `role_code`. A role at or above the person never shows; if the backend still refuses, the error text of the reason is shown.                                     |
| Remove                | row menu              | Asks first (`DELETE /organization_member/delete?id=`). The owner row has no menu, and nobody removes themselves (they use Leave in Settings).                                                                                                                                                                                                                                                       |
| Hand the company over | row menu              | Only the owner, to another active member (`organization.transfer`). A window explains the effect, lets the owner pick **the role they keep afterwards** (`previous_owner_role`; "Let the system choose" sends nothing) and asks to type the company name. After it the old owner's session in that company ends, so the web goes to sign-in with a notice, then they enter again with the new role. |
| Seats meter           | top of Members        | "N of M seats", split into members and invitations waiting, with a striped bar. Seats come from the `members` metric of `GET /me/usage`. On the last seat it warns; when full, **Invite** is disabled with the reason. With no limit it says how many are in use. A `402 seats_limit` from the backend shows the text of the web, never the backend text.                                           |
| Invitations           | `/org/invitations`    | The form (email, a role below the person, "send the invitation by email") and the table of the invitations of the company with their state: **Pending**, **Accepted**, **Expired**, **Canceled**. Pending ones can be sent again (`POST /organization_invitation/{id}/resend`) or canceled (`DELETE`, after a confirmation).                                                                        |
| Invitation link       | after invite / resend | When the email is not sent, or after sending again, the link (`accept_url`) appears once with **Copy link**. The backend shows it only that once, so later it cannot be copied: send again to get a new one.                                                                                                                                                                                        |
| Only you are here     | `/org/members`        | When the person is alone, a card with the invite form, so the first teammate takes one step.                                                                                                                                                                                                                                                                                                        |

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

| Screen               | Where                                 | What it does                                                                                                                                                                                                           |
| -------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The ladder           | `/org/roles`                          | A table of the roles of the company, the highest level first: **Role**, **Level**, **Type**, **People** and **Permissions**. On a phone each row is a card. **New role** is on top.                                    |
| The editor           | `/org/roles/new`, `/org/roles/[code]` | A full page: name, description, level, and the permissions grouped by module, one switch each. A bar at the bottom keeps **Save** in reach. The role of the person and the roles at its level or above have no editor. |
| Back to the template | editor of a copy                      | Asks first. The copy of the company goes away and the people who had the role keep it, with what the template gives.                                                                                                   |
| Delete               | editor of an own role                 | Asks you to type the name of the role. Disabled while people hold it.                                                                                                                                                  |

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
of its template); only the level of an own role is a slider, between 11 and the level just below yours.

**Why a switch is off.** The permissions are the ones of the company (the `organization` scope), grouped by module,
with the name and the description in your language (a permission without texts shows its key). Nobody gives a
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
`upgrade_available`): the screen shows "5 of 10 seats" and offers a plan with more.

## Errors a person reads

The backend speaks English for developers (`info`). **The web never shows `info`, nor the name of a field or a
column, to a person.** It reads the stable codes and writes its own text in each language:

- `data.reason` for a rule (`seats_limit`, `last_owner`, `custom_roles_disabled`...): a text of `messages/{en,es}.json`;
- `data.errors: [{ field, code, params? }]` for a form: the text of the code (`required`, `too_long` with
  `params.max`...) under the field, with the label of the field;
- an unknown code: the generic, friendly error with a way to try again.

See [Architecture](architecture.md) and [Security](security.md).
