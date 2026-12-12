# SaaS shapes, role hierarchy, roles per company and branding

Status: **proposal for the owner gate** (2026-12-04). It extends [100-phase-2-saas.md](100-phase-2-saas.md) and the
backend guides `multi-tenant` and `roles-and-permissions`. Nothing here is built yet.

The owner's request: the template must serve several kinds of SaaS, chosen at install time and changeable later, with a
clear ladder of roles. The company owner is the super admin of their own company. More roles can be created when a
product needs them. A role below another can never affect anything above it.

## 1. What exists today (backend 2.1)

- `TENANCY.MODE` = `single` (one account is the customer) or `multi` (companies with members). Moving from single to
  multi is a command with a backup (`tenancy:to-multi`); nothing is deleted.
- Levels: client 10, admin 60 in multi (80 in single), owner `org_owner` 70, super admin 100.
- Rules enforced in `RoleGuard`, inside the transaction:
  - nobody manages a person or a role of their level or higher, except the super admin;
  - nobody gives a permission they lack, nor a wider scope;
  - nobody changes their own role;
  - there is always one super admin and one owner per company.
- Every permission has a scope: `platform` or `organization`. The admin of a company only holds `organization`
  permissions.
- **Missing:**
  - roles are **global templates**, so a company cannot edit or create its own;
  - no product presets;
  - no seat limit;
  - no branding per company;
  - no parent/child companies.

## 2. SaaS shapes (presets)

A shape is a **preset of switches**, not a separate code path. The installer (`tenshi-init` in the backend, `tf init`
in the web) asks "What kind of SaaS is it?" and writes the switches. Each switch can later be changed alone.

| Shape | Examples of the kind | Who is the customer | Switches it sets |
| ----- | -------------------- | ------------------- | ---------------- |
| **personal** | note apps, personal tools | one account | `MODE=single` |
| **team** | issue trackers, team chat, docs for teams | a company with owner, admins and members | `MODE=multi`, `SIGNUP_CREATES_ORGANIZATION=true`, `SEATS=true` |
| **team, solo plans** | the same product sold also to one person | a company of one; the plan has 1 seat | as team; the plan sets `members` = 1 |
| **agency** (2.1l) | tools where an agency runs the accounts of its clients (social media, marketing) | an agency company with client workspaces under it | as team + `SUB_ACCOUNTS=true` |

Two switches apply to every multi shape:
- `ORG_CUSTOM_ROLES` (fixed roles or roles each company edits);
- `ORG_BRANDING` (`off`, `basic`, `white_label`).

**Not a shape:** managing several third-party accounts, such as social profiles or stores, inside one workspace. That is
product data (entities of the project, built with `generate feature`), not tenancy. Only when an agency must invite
its **clients** into their own space with their own users is it the agency shape.

**Changing later**, without breaking the app or the data:
- Every switch is live except `MODE`, which uses the existing command and a restart.
- Turning a switch off **keeps the data** and stops using it. Turning it back on restores it. Examples:
  - with custom roles off, members fall back to the template their role was copied from (or to the default member
    role), and the company's roles stay stored;
  - with branding off, the default look comes back.

## 3. The role ladder

Two ladders that never mix:

| Ladder | Level | Role | Holds | Created by |
| ------ | ----- | ---- | ----- | ---------- |
| Platform (the people who run the SaaS) | 100 | super admin | everything; at least one always | seed |
| | 81–99 | platform staff (support, finance...) | only `platform` permissions chosen for them | super admin |
| | 10 | client | the base role of every customer account | seed |
| Company (inside one customer company) | 70 | **owner** | **every** `organization` permission, always; not editable | seed; one per company |
| | 60 | admin | template; the owner decides what it holds in their company | seed |
| | 11–59 | custom roles (manager, editor, viewer...) | a subset of what the creator holds | the owner, or someone with `organization.role_manage` |
| | 10 | member (default) | template | seed |

**Not every company has every role** (owner rule, 2026-12-04). Only the owner and the member are needed. Each product
and each company is different: the admin template is optional (the platform stops offering it), and a company makes
only the roles it needs. A company can run with an owner, a support role and members, and the owner is its super admin.
Screens and examples never assume an admin exists.

**The golden rule** (already in `RoleGuard`; it extends to roles per company): you can only act on people and roles
**strictly below** your level, and you can only give what you hold.

**What a person sees** (owner rule, 2026-12-04): the roles **below** their level, and their own role. The roles at
their level or above are never shown, not even their names: an admin does not see that an owner role exists. The API
enforces it (the list leaves them out and every route answers `404` for them, as if they did not exist), so the
hierarchy of the company stays private. The screen of roles is only for whoever holds `organization.role_manage`
(by default only the owner); the others never see it, and use the role list only to pick a role they may give.

| Actor | Can act on | Never on |
| ----- | ---------- | -------- |
| Super admin | everything, including entering a company (audited switch) | — |
| Owner | every member and role of the company: give and take roles, edit permissions of the roles below, invite, remove, billing, branding, close, transfer | the platform |
| Admin | members and roles below 60, with only the permissions the owner left to it | the owner, other admins, the admin role itself |
| Custom role | what its permissions allow, on levels below its own | anything at its level or above |

Owner-only, always: close the company, transfer ownership, and manage admins (by level). One owner per company, as
today. Transfer makes the old owner an admin.

## 4. Roles per company (backend request B13, sub-phase 2.1j)

- **Templates stay global.** The super admin creates them and marks for each:
  - `is_org_assignable`: a company may give it (exists today);
  - `org_editable` (new): a company may change it. Products with fixed roles leave it off.
- **Copy on write.** When a company edits a template, it gets its own copy for that company only. The copy keeps
  `based_on` (the template code); the template and other companies do not change. "Reset" deletes the copy and goes back
  to the template.
- **Own roles.** A company creates roles at levels 11–59, below the creator, with a subset of the creator's
  `organization` permissions.
- **Data:** `roles` gets `organization_id` (null = template) and `based_on`. MariaDB treats NULLs as distinct in a
  unique index, so uniqueness uses a stored generated column, e.g. `org_scope = IFNULL(organization_id, '')`, with
  `UNIQUE(org_scope, code)`. The agent checks how `role_permissions` keys roles today and adapts.
- **Resolution:** the membership keeps `role_code`. The effective role is the company's copy if there is one, else the
  template. The permission cache is keyed by company and code, and the version stamp moves per company. A change takes
  effect at once, with no new login.
- **New permission** `organization.role_manage` (organization scope). The owner always has it and can give it to the
  admin, who then edits only roles below 60.
- **Visibility:** the list and the detail return only the roles below the actor's level and the actor's own role; a
  role at its level or above answers `404`, also on edit, reset and delete (section 3).
- **Endpoints (names follow the project's conventions):**
  - list the roles of the company: templates and copies, with level, members count, editable flag and origin;
  - create, edit, delete and reset a role (delete is refused while members hold it; the answer says how many);
  - set the permissions of a role (only `organization` scope, only what the actor holds);
  - list the permissions the actor may give.

  Every change is audited.
- **Switch** `TENANCY.ORG_CUSTOM_ROLES`, off by default. Off: the list is read-only and only templates apply.

## 5. Seats (part of 2.1j)

- Plan limit `members`: active members **plus pending invitations** count, so nobody invites past the limit.
- Over the limit, invite and add answer the same `402` as other limits, with "change plan". The screen shows a meter
  ("5 of 10 seats").
- Switch `TENANCY.SEATS`. A plan without the limit has no cap.
- A plan paid per person has no limit of its own: the limit is the seats the company bought (section 19).

## 6. Branding and white label (backend request B14, sub-phase 2.1l)

- **`basic`:**
  - the company logo (uploads module), name and accent color in the shell for its members;
  - the company name in invitation emails;
  - the color is validated for contrast (AA) on both themes, with the web's `ON_ACCENT: auto`.
- **`white_label`:**
  - `basic`, plus hiding the SaaS brand ("powered by");
  - a sign-in page per company (`/o/{slug}/sign-in`) that shows its brand before login;
  - the sender name of emails sent for that company.
- **Custom domains** (CNAME and TXT): built in phase 2h, see section 18.
- **Gated by plan feature** (`branding`, `white_label`; plan features already exist), so the SaaS creator decides which
  plan includes it. Switch `TENANCY.ORG_BRANDING` = `off` | `basic` | `white_label`.
- **Endpoints:**
  - read and update the branding of the active company (`organization.update`);
  - a public read by slug for the sign-in page, with no private data.

## 7. Agency (phase 2, with branding: backend 2.1l and web 2e; owner decision 2026-12-04)

The kind of product where the customer is an agency that runs the accounts of its own clients, such as a social media
or marketing agency managing many brands. It ships together with branding, because agencies are the main users of
white label.

- **Structure.** An agency is a company. Each client is a **client workspace**: a company with `parent_id` = the agency,
  with its own data, plan limits and members. Every workspace stays its own tenant, so isolation is unchanged.
- **Agency team access** (cascading).
  - Each agency role maps to a role inside client workspaces. For example, agency admin becomes admin in every client,
    and agency member becomes editor only in the clients assigned to them.
  - Access is either "all clients" or "assigned clients".
  - Entering a client workspace is a switch, as today, and it is audited.
- **Client people.**
  - A client can invite its own people into its workspace, with workspace roles.
  - They never see the agency, other clients or the agency's members.
  - Golden rule: a client-side role never affects an agency person.
- **Ownership.**
  - The agency owns the client workspaces it creates.
  - It can **transfer** one to the client. The client becomes the owner, and the agency either keeps collaborator access
    or leaves, the client chooses.
  - Nothing is deleted on transfer.
- **Billing**, chosen per project:
  - `parent`: the agency pays one subscription that covers N client workspaces (plan limit `client_workspaces`);
  - `each`: every client workspace pays its own.
- **Brand.** With white label on and the plan feature, the agency's brand covers all its client workspaces. A client
  logo inside the workspace is optional.
- **Agency overview.** A read-only dashboard with counts across its own client workspaces only, done with grouped
  queries limited to its children, never a free cross-tenant read.
- **Switches:**
  - `TENANCY.SUB_ACCOUNTS` (off by default);
  - `TENANCY.SUB_ACCOUNT_BILLING` (`parent` | `each`);
  - `TENANCY.ORG_BRANDING` (`off` | `basic` | `white_label`), plus the plan features `branding` and `white_label`.

  Each SaaS decides whether it allows them, and each plan whether it includes them.

## 8. Web changes

- **Installer:**
  - `tf init` asks the shape and writes `tenshi-frontend-config.json`;
  - the web always follows `/app/capabilities` and `/me/context`; the backend's switches win.
- **Menus by shape:**
  - personal: Account > Subscription, Credits; no company screens;
  - team: the Organization area of spec 100;
  - agency (2e, only with `SUB_ACCOUNTS` on and `organization.kind === "agency"`): the Organization area gets
    **Clients** and **Team access**, and the switcher a section "Clients of {agency}"; the people of a client workspace
    see the same menu as any team company and never the agency (see section 17).
- **Roles of the company** (2a when `ORG_CUSTOM_ROLES` is on; sketches approved 2026-12-04):
  - the menu item and the screen exist only for whoever holds `organization.role_manage` (by default the owner);
  - a **table** (role, level, type, people, permissions), highest level first: the roles below the actor, plus the
    actor's own role read-only and marked "You"; nothing above it is drawn (the API does not return it);
  - only the roles the company has: no row is assumed (an admin row appears only if the company has that role);
  - the editor is a **full page**; it groups permissions by area with toggles;
  - toggles the actor cannot give are disabled with the reason; one the role already has can be turned off (taking a
    permission away is always allowed) but not back on, and its reach does not change;
  - "based on Admin" with a reset action;
  - typed confirmation to delete;
  - on the phone, stacked cards and a full-screen editor.
- **Create your company:** one step, with a waiting invitation shown above the form (sketch option A).
- **Members:**
  - the role select only offers roles below the actor;
  - the seats meter beside "Invite".
- **Docs** (en/es, written in the same sub-phase as the code):
  - 2a adds `docs/{en,es}/saas-and-roles.md`: shapes, account and companies, the role ladder, roles per company, seats;
  - `architecture.md` and `security.md` get the rule that the web maps error codes and never shows the backend `info`;
  - `configuration.md` gets the shape setting.

  Each later sub-phase documents its own screens.
- **Before building 2a:** sketches of the screens that were not in the first sketches, for the owner's visual approval:
  - the roles ladder and editor;
  - the onboarding step "create your company";
  - "create a company" from the switcher;
  - the closing preview;
  - the seats meter.
- **Branding** (sub-phase 2e, after 2d; built, see section 17):
  - logo upload, color with live preview of the shell in light and dark, and a contrast warning;
  - the white-label sign-in page.

## 9. Order of work (updates spec 100)

| Step | Content |
| ---- | ------- |
| backend 2.1i | running: invitations, billing permission, closing, counts, contract, resume, quote, dates, job every 60 min |
| backend **2.1j** | API messages in English with stable codes (section 11), one account and many companies (section 10), shapes and switches, roles per company (B13), `organization.role_manage`, seats, demo in multi mode |
| web **2a** | companies, members, invitations, roles of the company (table and editor), seats meter |
| backend 2.1k | trial with or without card, coupon quote, receipts, rest of the contract |
| web 2b, 2c, 2d | plans and subscription, payments and checkout, credits and notices |
| backend **2.1l** + web **2e** | branding, white label and the agency shape (section 7) |
| backend **2.1q**, **2.1r.2** + web **2h** | the own domain of a company (section 18) |
| backend **2.1r**, **2.1r.2** + web **2i** | seats paid per person, texts of what is sold per language, system notices (section 19) |

## 10. One account, many companies (owner answer to question 5, 2026-12-04)

Big team products keep the **person** apart from the **company**, which is how a person invited to someone else's
company can later start and pay for their own:
- A GitHub user account belongs to many organizations and can create a new one at any time.
- An Atlassian account joins several sites and can start a new site.
- Slack and Notion offer "create a new workspace" in the switcher.

Tenshi follows the same rules:

- **The account is the person; the company is the customer.** Signing in, 2FA, profile and sessions belong to the
  account. Data, plan, payments, credits and branding belong to the company. Leaving a company never deletes the
  account, and the work stays with the company.
- **Anyone can create their own company at any time**, from the switcher ("Create a company"), also while being a member
  of others. They become its owner, with its own subscription and payment method. This is an **account** action, so it
  is checked against the platform role, never against the role the person holds inside the current company. (Today the
  effective role inside a company is used, so a member whose company role lacks `organization.create` could not do it.)
- **Switches:**
  - `TENANCY.USERS_CAN_CREATE_ORGANIZATIONS` (default true; false for invite-only products);
  - `TENANCY.MAX_OWNED_ORGANIZATIONS` (default 5, 0 = no limit; stops abuse).
- **Trial abuse:** a free trial is once per company today, so a person could create companies to get endless trials.
  The trial becomes once per company **and** once per owner account (`PLANS.TRIAL_PER_OWNER_ACCOUNT`, default true).
  When the trial asks for a card, the provider's card fingerprint is also checked where the provider gives one.
- **No company yet:** `/me/context` says `organization: null` and whether the person may create one. The web shows the
  onboarding step (create a company) or "waiting for an invitation".
- **Sign-up with an invitation:** the person accepts and enters that company, and skips the onboarding step. They can
  still create their own company later.
- **Leave a company:** a member can leave on their own, except the last owner, who must transfer first (as today).

## 11. Messages of the API and what the user sees (owner rule, 2026-12-04)

- **The API speaks English only.** `info` is for developers and logs. Only the web is multi-language.
- **The web never shows `info` to the end user.** Every error carries a stable code: `data.reason` for business rules
  (exists), and for validation `data.errors: [{ field, code, params? }]` with codes such as `required`, `invalid`,
  `too_long` or `not_found`. The web maps each code to its own text in each locale. A field error is shown under that
  field with the field's label, never with the API name. An unknown code shows the generic, friendly error with a retry.
- **Field and column names never reach the end user**, in any message: a text like "price_id is required" must not be
  seen.
- **Exception:** content the backend itself delivers to people stays multi-language, because the web does not draw it:
  - emails and notifications;
  - the human names and descriptions of permissions (catalog data, `texts: {en, es}`).
- 2.1i added a Spanish `info` by `Accept-Language`. That is reverted in 2.1j: `info` stays English, and the stable
  codes are kept.

## 12. Owner answers (2026-12-04)

1. One owner per company, plus admins: **accepted**.
2. The owner edits roles and can give `organization.role_manage` to the admin: **accepted**.
3. Pending invitations use a seat: **accepted**.
4. Branding is a plan feature: **accepted**, and only in the shapes with companies (team, agency), never in personal.
5. Onboarding creates the company, and an invited person skips it: **accepted**, plus "one account, many companies"
   (section 10).
- Tests and a demo in **multi** mode are required (the current demo is single): 2.1j sets up a second demo in multi
  mode with sample companies.
6. Sketches of 2a (2026-12-04): roles as a **table** (option B), the role editor as a **full page** (option A), create
   your company in **one step** (option A); the switcher, the closing preview and the seats meter approved as drawn.
7. **Not every company has every role**, and **a person sees only the roles below their level and their own** (the
   roles screen only with `organization.role_manage`): section 3. The backend part went into 2.1j.

## 13. Open questions for the owner (with recommendation) — answered, see section 12

1. **One owner or co-owners?** Recommendation: **one owner**, as today, plus admins. One person answers for billing and
   closing, and transfer covers the change of hands.
2. **Who edits roles?** Recommendation: the owner. The owner can give `organization.role_manage` to the admin, who then
   edits only the roles below it.
3. **Do pending invitations use a seat?** Recommendation: **yes**, the usual rule; revoking an invitation frees it.
4. **Branding by plan?** Recommendation: **yes**, as a plan feature. The SaaS creator chooses which plans include it.
5. **Sign-up in the team shape.** Recommendation:
   - right after sign-up, one onboarding step asks the company name and creates it;
   - someone who arrives with an invitation skips it and joins that company.

## 14. Implementation notes, phase 2a.2 (members, invitations, seats, hand-over)

Built 2026-12-05 in `src/features/organizations`, with `/org/members` and `/org/invitations` beside `/org/settings`.

- **Names and emails come from the backend (phase 2a.2b).** Each member row has `first_name`, `last_name` and `email`
  (`null` when the account was deleted), and each invitation has `invited_by_name`. The screen shows first and last name;
  without them the email; for a deleted account the words "Deleted account" (never an id). The invitations column
  "Invited by" shows `invited_by_name`, empty when `null`.
- **Search, order and pages are done by the backend.** `/org/members` sends `page`, `size`, `sort`, `order`, `q` and
  `role_code` (`toBackendQuery`) and reads `pagination.total`; it never loads the whole company. `q` looks in first name,
  last name and email. The table orders by `name` (first, then last name), `email` and `created_date` ("Member since").
  There is no order by role: the backend orders by role code, not by the name a person reads. The role filter stays.
  Without `status` the backend lists only `active` and `suspended`, and the total counts only them.
- **What used the whole list before.** The seats meter counts members as `used` of `/me/usage` minus the pending
  invitations (both from the backend). "Only you are here" needs `total` 1, that member being the person, and no search
  or filter on the list.
- **Seats** come from the `members` metric of `GET /me/usage` and count active members plus pending invitations, as the
  backend does. A late `402 seats_limit` is shown with the web's own text under `errors.reason.seats_limit`.
- **Hand-over** (`POST /organization_member/{id}/transfer_ownership`, body `previous_owner_role`): the backend ends the
  sessions of the old owner in that company (`x-end-sessions-in`). The action tries to re-enter the company; when it
  cannot, the cookie is cleared and the person lands on sign-in with a notice. The role selector lists only roles the
  company has below the owner; "let the system choose" omits the field.
- **Resend** uses the real route `POST /organization_invitation/{id}/resend` (request B3 is met), not delete plus add.
  The invitation link is shown once (create or resend); it cannot be copied later.
- **Skipped on purpose:** counters on the tabs (they would cost one more call per page), an Upgrade link in the seats
  card (plans arrive in 2b), and "add an existing user" (`POST /organization_member/add`).
- **Adding an existing account without an invitation is not built, on purpose (decision of 2026-12-06).** In a public
  SaaS a company only invites and the person accepts (GitHub, Slack, Notion, Figma, Linear, Vercel, Stripe): adding
  someone directly skips their consent, shows their name and email to the company, and its `404` tells whether an email
  has an account. It is standard only where the company owns the accounts (internal tools, Google Workspace, Microsoft
  365). So the backend route is **off by default** (`TENANCY.MEMBERS_DIRECT_ADD`, read by the web as
  `saas.members_direct_add`; off, it answers `404` like a missing route) and a
  project turns it on only for that case. The web has no button for it, and the platform console (2a.4) neither: support
  enters the company as support, resends the invitation or copies its link.
- **Roles** never assume a role named admin: the rules compare `systemKey` and levels only, and the mock company has none.

## 15. Implementation notes, phase 2a.3 (roles of the company)

Built 2026-12-06 in `src/features/organizations`, with `/org/roles`, `/org/roles/new` and `/org/roles/[code]`.

- **Where the tab lives.** A fourth tab of the company page (Members, Invitations, **Roles**, Settings) declared with
  `parent: "org.home"` (spec 030 section 4): not in the menu, listed by the palette. It needs `organization.role_manage`,
  `multi` with a company, and `org_custom_roles`. The `visible` rule of an entry only sees the context, not the
  capabilities, so the shell layout passes the entries through `navFor(allNav, saas.customRoles)`: with the switch off the
  entry is gone from the tabs, the palette and `canOpen`, and the pages answer `404` (like `single`/`personal`).
- **The backend does not make the code of a role.** `POST /organization_role/add` needs `code`. The web makes it from the
  name (`codeFromName`: lowercase, no accents, `_`, at most 60 characters) and, when the backend answers `code_taken`
  (a code of a platform template the web cannot see), tries `_2`, `_3`... up to five times. The person never sees a code.
- **Editor rules.** The level slider (11 to 59, always below the person) exists only for a new role and for an own role: a
  copy of a template keeps the level of its template (the backend refuses another). Editing a template shows the notice
  before saving; the copy is made by the backend on the first save. The permissions the catalog does not list but the role
  holds are sent back as they were (the backend replaces the whole list).
- **Switches.** `can_give` of `GET /organization_role/permissions` decides: `null` is off with the reason, even when the
  role already holds the permission (the screen cannot tell whether the person may take it away; the server allows
  taking away, and the choice is left to the owner of the role); `own` removes "Everything" from the scope select unless
  the role already has it. The texts are the `texts` of the language of the person, then `name` (the backend writes it in
  `Accept-Language`), then the key.
- **Type column.** `based_on` is only a code, so "Based on X" shows the code made readable (`humanizeCode`), not the name
  of the template.
- **Delete.** `role_in_use` has no count in its answer: the editor uses `members_count` of the role it just read (a
  waiting invitation also blocks, and then the text says people or invitations). Only a role of its own is deleted; a
  copy goes back to the template instead.
- **Revalidation.** Every action revalidates `/org/roles`, `/org/members` and `/org/invitations`, so the role selects
  list the change. The members and invitations pages read the roles on every request, they cache nothing.
- **The role of the person** is the one that is not below them (`level >= their level`): the backend sends only roles
  below plus their own, so the web never compares role codes.
- **Mock.** `e2e/mock-backend` keeps the copies, the own roles and the deleted ones per company in memory
  (`/__custom_roles` turns `ORG_CUSTOM_ROLES` on and off) and applies the rules of the real routes.
## 16. Implementation notes, phase 2a.4 (the console of the companies)

Built 2026-12-06 in `src/features/organizations` (`console-rules.ts`, `console-pages.tsx`, `settings-page.tsx`,
`dal/console.ts`, `actions/console.ts`) with `/platform/organizations` and `/platform/organizations/[id]`. Backend 2.1 (platform console).

- **Hand-written, not generated.** The generated list of the companies was replaced (its spec and the `*.generated.*`
  files were deleted): it needs a filter by status, a link to the detail and badges that the generator does not draw. The
  menu entry moved to `nav.ts` (`organization.get_all`).
- **404 where there are no companies.** `single` and `personal` answer 404 for the console, as the other company screens do.
- **Rules in one pure file.** `companyActions` (which button for a status and the permissions), `blockedBySupport` (what
  a visit blocks) and the time helpers are in `console-rules.ts` and tested without a page. The actions re-check the
  permission and the id (`COMPANY_ID`) and the backend decides.
- **One closing panel.** `ClosePanel` is shared by the owner (Settings, `DangerZone`) and the platform (detail): the same
  preview, typed name and undo. The platform variant checks the typed name against the name the backend sent.
- **Support is a session, not a membership.** Starting a visit takes the new tokens and writes the session cookie like the
  company switcher does (`createSessionData` and `writeSessionCookie`, keeping `created`). `/me/context.support` gives
  `mode`, `until`, `reason` and `organization_id`; the shell layout draws the banner from it and wraps the pages in
  `SupportModeProvider`, so a client component asks `useSupportBlock(permission)` for the reason to disable itself.
- **The mode decides in the page, the backend decides for real.** `read` turns off every change with "Support mode: view
  only"; `write` turns off only `organization.transfer` and `organization.close`. A forced request reaches the backend and
  gets `403 support_read_only` or `support_not_allowed`; the web shows its own text (the e2e edits a form to prove it).
- **A visit that ends.** `401 support_visit_ended` on the context call sends the person to `/sign-in?support=ended` with a
  notice and `returnTo=/platform/organizations`: after the visit the tokens are the visit's and there is no platform
  session to go back to. This is a decision for the owner (the alternative needs a backend answer with new tokens).
- **A suspended company.** The backend ends the sessions at the suspension; a token that slipped answers `403
  organization_suspended` on the context call, and the web goes to `/sign-in?support=suspended`. The switcher and
  **My account > Companies** show **Suspended** (disabled, not enterable); only the owner receives `suspended_reason`.
  An account whose only company is suspended lands on the welcome screen (the login enters no suspended company), which
  shows a warning per suspended company (the reason only for the owner) instead of the "waiting for an invitation" block.
- **Visits in Settings.** The section appears with `organization.update` and `support_access` not `off`. The endpoint still
  answers with support off (it is history), but the web hides the section. It lists the latest 25 visits.
- **The length of a visit** comes in `saas.support_session_minutes` of `/app/capabilities` (`SUPPORT_SESSION_MINUTES`,
  60 when the backend does not say): the dialog says the exact minutes and the banner shows the real end hour.
- **Mock.** `e2e/mock-backend/support.ts` keeps the visits and a clock the tests can move (`/__support` sets
  `support_access` and advances minutes; `/__member` adds a membership). The mock suspends, reactivates (409s), reads and
  renames by id, closes another company, ends the sessions of a suspended company and applies the door of the real
  backend: `403 support_read_only`, `403 support_not_allowed`, `401 support_visit_ended` and `403 organization_suspended`.

## 17. Implementation notes, phase 2e (company brand, white-label sign-in and the agency)

Built 2026-12-08 in `src/features/branding` and `src/features/agency`, with pieces in the shell (`components/shell`), the
billing subscription page and the client (`lib/tenshi`). Backend 2.1l. This closes phase 2 SaaS (2a to 2e). User docs:
`docs/{en,es}/branding-and-agency.md`.

- **Brand and agency are tabs of the company page**, not sub-pages of Settings: `/org/brand`, `/org/clients`,
  `/org/clients/[id]` and `/org/team-access`. Each tab is closed by its own switch (`ORG_BRANDING`, `SUB_ACCOUNTS`) in
  `navFor`, so an app without them has no tab, no palette entry and a 404.
- **The brand never trusts the web's own math.** `lib/design/brand.ts` works out the contrast of the accent on both themes
  (3:1) and of the text on it (4.5:1, black or white) to warn while the person types; `400 low_contrast` is the last word
  and shows on the field. The text on the accent is the one of the **base** accent (what the backend calls `on_accent`),
  and the hover and pressed shades move away from it, so a color that passes never ends with unreadable text on a button.
- **Tokens live on `:root`**, so the preview paints each theme with inline styles from `brandTokens`, and the shell injects
  the brand CSS in a `<style nonce>` (`BrandStyle`, with the nonce of the document: specs/020-security.md section 4). Nothing
  inline is allowed besides that.
- **The logo goes through the web in both directions.** Upload: the browser posts one multipart file to
  `/org/brand/logo` (a route handler; `Content-Length` is required, `411`, and the size is checked before the body is read,
  `413`); the server runs the tus calls (`POST /uploads/files`, `PATCH` with `application/offset+octet-stream`) and then
  `POST /organization/branding/logo`. The tus answers have no JSON body, so the client gained `headersOnly` (returns
  `{ status, location, offset }`), `rawBody` and `headers` (never the protected ones). Download: `/brand/logo/{file}`
  (filename checked with `LOGO_FILE`), so the page keeps `img-src 'self'`.
- **White-label sign-in** is `/o/{slug}/sign-in`: the same page as `/sign-in` inside a layout that asks
  `GET /organization/branding/public?slug=`. An unknown, closed or not white-label slug is the same `404`, and the web shows
  the normal sign-in instead of an error. The public pages share `PublicFrame` (brand or app).
- **A company with no client yet is `standard`.** The backend says `kind: agency` only when the company has clients, and
  a client space is `standard` to its own people. So the tabs show for `standard` companies that hold
  `organization.client_read`, and the layout asks the smallest page of the overview once (`clientsTabsShow`): a client
  space answers `404` and gets no tab and a 404 on the pages. Decision for the owner: the alternative is a flag in
  `/me/context` that says "may run clients" (backend change).
- **The client list comes from `/organization/clients/overview`** (totals plus a page with members, plan and covered). The
  backend has no `q` search on this list, so the search, the status filter and "handed over" filter the page in the web.
- **Rules and assignments.** The roles offered for a rule are those of the agency itself (`organization_role/get_all`), the
  selects hold only what the person may give and the backend answers `403 forbidden_level`. Saving or removing a rule, or
  an assignment, ends sessions: the page warns first.
- **Enter and return** use the same session swap as the company switcher. `403 not_member` says "You are not assigned to
  this client". The strip "You are in {client}, of {agency}" needs `kind: client` **and** `agency_access`; the people of the
  client never receive `agency_access`, so the strip and the section "Clients of {agency}" cannot show for them.
- **Transfer** is deliberately in this order: invite first (Invitations of the client space), then the email, then the name
  of the space typed. The client decides about the agency in Settings (`agency_access`): keep as collaborator with a role or
  remove it (typed name). The card shows only to `kind: standard` with `organization.transfer` and the switch on.
- **Billing.** `covered_by_agency` of `GET /me/subscription` replaces the summary with "Covered by {agency}" and hides every
  pay button; the plan list says the same. The agency is named only for agency people (`agency_access` not null); the
  client's people read "Covered by the account that manages this space". `409 covered_by_agency` has its own text. With
  `SUB_ACCOUNT_BILLING=each` nothing is covered and `client_workspaces` does not exist, so there is no limit sheet.
- **Mock.** `e2e/mock-backend/{tenancy-state,branding,agency}.ts` and the `/__tenancy` control (`billing`, `branding`,
  `client_limit`, `uploads`, `default_plan`, `plan`, `sub_accounts`). The mock keeps the backend rules (contrast on both
  themes, unique and retired slugs with 90 days of wait, the plan limit, `x-end-sessions-in`, the hand-over needing a member
  who is not of the agency).
- **Tests.** vitest: `lib/design/brand.test.ts` (contrast edge cases, tokens), `features/branding` (rules, the preview),
  `features/agency/rules.test.ts` (the written confirmation, the strip, the menus by type of company, assignable people),
  the tus client, the error mapping and the session context. Playwright against the mock: `e2e/branding.spec.ts` and
  `e2e/agency.spec.ts`. Against the real backend: `e2e/real/brand.spec.ts` and `e2e/real/agency.spec.ts`
  (CI sets `TENANCY.SUB_ACCOUNTS=true` and `TENANCY.ORG_BRANDING=white_label`).
- **Backend gaps noted (not fixed here).** `GET /organization/clients` has no search; the openapi lists a spurious `?id=`
  on some `PUT` and `POST` routes; a company cannot tell, from `/me/context`, whether it may run clients before it has one.

## Notes of phase 2g.1 (walk-through of the owner, the part without new backend)

- **Invitations.** The form asks "how to invite": **By email** (default) or **Copy a link**; the button follows ("Send
  invitation" / "Create link"). The form field is `delivery` (`email` | `link`); `link` sends `send_email=false`. After
  creating, a link made to share is shown big with Copy and the one-time note; an email that went out says so and keeps the
  link in a detail. The list offers **Resend email** and **New link** (`POST /organization_invitation/{id}/resend` already
  takes `send_email`, so no backend change). The link is shown once because the backend keeps only a hash of it.
- **Switcher search.** From `SWITCHER_SEARCH_MIN` = 7 options (companies plus client spaces) the switcher (menu and phone
  sheet) shows a search field (no accents, no capitals; Down, Enter, Esc) and **See all companies** to
  `/account/companies`, which searches (same threshold) and pages by 20 in the browser. The helper is `lib/text-search.ts`.
- **Charts.** Months, reasons and plans have a tooltip with the exact values (mouse, focus with the arrows, tap), clamped
  inside the card; `aria-label` per bar; the table stays. The SVG is `role="group"` and each bar `role="img"`.
- **Agency help.** A one-line "Who do I invite where?" with an InfoTip on Clients and Team access.
- **Mock.** `/__companies` gives a person `count` extra companies (`e2e/switcher-search.spec.ts`).

## Notes of phase 2g.2 (backend 2.1p: plans that fit, back to Free, kinds and the console)

- **Contract.** Synced from 2.1p: neutral plans **Free / Pro / Agency** and the metric `exports_per_month` (the mock,
  fixtures and e2e use them). `over` items are `{metric, limit, used, members?, invitations?}`; the web reads them in
  `features/billing/plan-fit-rules.ts` (`overWire`, `excessOf`, `fixHref`, `pausePreviewOf`, `overOfError`).
- **Downgrade only if it fits.** `/billing/plans` asks `GET /me/subscription/fit?plan_code=` for each smaller paid plan
  (in parallel, server side). A plan that does not fit keeps its button disabled and shows `OverNotice`: one sentence per
  item (people with pending invitations counted, client workspaces, any other metric by name) and links to Members,
  Invitations or Clients. The quote now carries `over`: `changePlanAction` refuses before calling the backend, and a
  `409 plan_over_limit` (a race) brings the same list through `failureOf`, so the dialog shows the notice in place of
  Confirm. A failed fit call counts as "fits" (the backend still refuses at the change).
- **Back to Free.** `offerFor` returns `backToDefault` (with the end of the period) for the default plan while a
  subscription runs, and `returning` once it is set to end. The dialog (`BackToDefaultDialog`) is a cancel at the end of
  the period, never blocked, with `PausePreviewNote`: what will be paused in the backend's order (newest invitations,
  then the last members, never the owner, then the newest client workspaces), "nothing is deleted" and links to choose.
  **Cancel subscription** on `/billing` shows the same preview.
- **Paused by the plan.** Members with `suspended_reason: plan_limit` show "Paused by the plan" with an InfoTip;
  **Reactivate** sends `PUT /organization_member/edit` with `status: active`; a `402 seats_limit` keeps the dialog open
  with the reason, and the one plan sheet of the app (spec 100, section 4) offers **Change plan** to who may.
- **Pause and resume a client.** `POST /organization/clients/{id}/pause|resume` (needs `organization.client_manage`)
  from the row menu and the client page; pause asks first; resume without room (`402 client_workspaces_limit`) leaves
  the plan sheet alone to offer **Change plan**, as creating a client does (no second window or toast on top of the
  sheet; on a phone both sit at the bottom). Any other refusal of resume is a toast. The overview counts `totals.paused`
  and its "Active" card shows `by_status.active` as it comes: since backend 2.1q it no longer counts the paused ones (2g.3
  removed the subtraction). The state filter has `paused` as its own value. A paused space can be handed over (it resumes) or closed from its page (`CloseClientCard`, typed name,
  `DELETE /organization/delete?id=`).
- **Kinds and paused spaces in the switcher.** `GET /me/organizations` brings `kind`, `agency` and `paused`. `KindBadge`
  ("Agency", "Client of {agency}", or "Client" when the backend names no agency: never guessed) in the switcher, the
  phone sheet and My account > Companies; the clients of an agency show only while the person is in that agency or in one of its clients (never from another company).
  A paused space is grey and disabled; in a menu a visible line says why (an InfoTip inside a menu item cannot be reached
  with the keyboard); in My account it has an InfoTip. A switch into one (`409 workspace_paused`) goes to
  `/account/companies?paused=1`; a session inside one ends with `401 workspace_paused` on the refresh (or `409` on
  `/me/context`) and lands on `/sign-in?support=paused`.
- **Console.** `GET /organization/get_all` rows bring `owner`, `owners_count`, `kind`, `agency`, `paused`: columns
  Owner (name, email, +N), Kind and a "Paused" status; filter `?kind=`; the search also matches owner emails. The detail
  adds owner and kind, and a read-only, paged list of members (`GET /organization/console/{id}/members`, its DAL in
  `dal/console-members.ts`) with "Paused by the plan".
- **Notices.** `PLAN_FIT_PAUSED` and `PLAN_FIT_MEMBER_PAUSED` bring their `action_url` since backend 2.1q, so the bell follows only
  the link of the notice (`internalPath`); the table of pages by code was removed in 2g.3.
- **Mock.** `e2e/mock-backend/plan-fit.ts` (`overOf`, `enforce`); `/me/subscription/fit`; `over` in the quote and
  `409 plan_over_limit` on the change and the purchase; pause/resume with `402`; `409` and `401 workspace_paused`;
  `/organization/console/{id}/members`; `?kind=` and owner search. Controls: `/__plan_fit` (`{id, plan}` applies a plan
  like the end of a period, `{pause}` pauses a workspace by name, `{suspend, id}` pauses a member by the plan) and `/__bell`
  (the two plan-fit notices). Tests: `e2e/plan-fit.spec.ts` at 1366 and 390, light and dark axe.
- **Backend gaps noted (not fixed here).** `get_all` lost `page`/`size`/pagination in the contract; the console members
  schema has no pagination; pause, resume and transfer list the id both in the path and in the query; `PUT
  /organization_member/edit` does not list its `402 seats_limit`.

## Notes of phase 2g.3 (backend 2.1p.2, 2.1q and 2.1s: gifts, action prices, billing notices, versions of a notification)

Guides: `docs/en/subscriptions.md` ("Giving a plan"), `docs/en/credits.md` ("The price of each action") and
`docs/en/notifications.md` (and `docs/es`). The custom domain of 2.1q is not here: it is phase 2h.

- **Complimentary plans.** `POST /subscriptions` gives a plan in three shapes: no end (`forever: true`, the one chosen at first),
  until a date (`current_period_end`) or one period (neither of the two). `complimentary` of the subscription drives everything: `ComplimentaryBadge` in the
  list, the detail of a company and the metrics; `GiftCard` on `/billing` (no payment, no card, nothing to cancel or resume); the
  plans are BOUGHT from a gift, never changed (`offerFor`), with no trial, and the plan cards and the summary of the order say that
  the gift is replaced. `409 complimentary` has its own text. The banner says nothing about a gift.
- **Action prices.** `/platform/credit-prices` (`credit_action_price.get_all` / `.update`): no "New", because the code of the app
  declares the actions. The wallet shows `GET /me/credits/prices` and the history names the `action` of each row. The `402` of an action
  travels in the cookie as `credits~<cost>` and the sheet reads the balance when it opens (the `402` does not bring it).
- **Billing notices.** `SUBSCRIPTION_*` and `PAYMENT_REFUNDED` are ordinary notifications of type `BILLING` with their
  `action_url`: the bell needed nothing but their icon and their tests.
- **A notification, one version per language.** With more than one active language (`languages` of the capabilities) the edit page
  is `TemplateEditor`: a tab for each language, its texts and its own Save; what is the same in every version (type, email design,
  also by email) is in one card below. With one language the generated form stays. Who can edit goes straight to the editor; who
  can only read keeps the read-only page. The list has one row per version with its language: the contract has no grouping by code,
  and grouping a page of rows in the web would lie about the total.
- **The generator** shows on top of the form a refusal about a field that the form does not have (`FIELDS`), so it is never lost.
- **Permissions of the platform roles** show their name in the language of the person, with the key beside it (2.1s).
- **Mock.** `e2e/mock-backend/notification-templates.ts`; `/__billing {sub: "gift" | "giftUntil"}`, `/__credits {spend}`,
  `/__bell {billing: true}` and `/__template`. Tests: `e2e/notification-templates.spec.ts` and the specs of each area, at 1366 and 390,
  light and dark axe, and a pass in Japanese.
- **Backend gaps noted (not fixed here).** `NotificationInput` does not declare `language`; `POST /Notification/add` does not list
  `409 version_exists` nor `400 invalid_language`; `GET /Notification/get_all` cannot group by code; the `402
  insufficient_credits` does not bring what the owner has.

## 18. The own domain of a company (phase 2h; backend 2.1q and 2.1r.2)

A company opens the whole app at its own address (`app.acme.com`) with its brand. The owner's rule: **the company creates two DNS
records and checks them; nobody ever reads a word about certificates; whoever runs the SaaS writes two lines in `.env`.** User
docs: `docs/{en,es}/branding-and-agency.md` ("Your own domain") and `docs/{en,es}/deployment.md` ("The padlock of your domain").
The rules of security, which come first, are in [020-security.md, section 8](020-security.md).

- **Which site.** `src/lib/site/` decides it with pure functions; `src/features/site/` asks the backend and remembers the answers;
  `src/proxy.ts` applies it. A page reads `currentSite()` or `currentCompanySite()`, never a header.
- **Who enters.** At the domain of a company the web reads `GET /me/organizations/by-domain?host=` **instead of**
  `/me/organizations`: the companies of the person that open there. It feeds the switcher, **My account > Companies**, the company
  entered after the sign-in and the check of the active one. Empty: "Your account has no access to {company}". The team of an
  agency also enters its client spaces (`/me/client_workspaces`), only when the agency itself is in that list. A person of a client
  space lands in it, and the web never tells them that there is an agency.
- **One door.** A session that works in a company of another site goes to `GET /site-access`, which enters the right company or
  closes the session. It only moves a session to a company of that site, so a link to it does no harm.
- **What changes there.** Name, logo, color and tab icon are those of the company (its initial in its color when it has no logo; without a
  color either, the tile takes the accent of the template, moved only as far as needed to be seen on light and on dark, and a
  letter that reads on it); no prices, platform, public site, sign-in with a provider, creation of companies nor open
  registration; the legal links open the main address, because the terms are those of the SaaS. The person context is adjusted in
  one place (`contextAt`).
- **The card "Your own domain"** in `/org/brand` has six states, from `domainScreen`: `locked` (not in the plan), `write`,
  `connect` (the two records and what was found in each one), `on`, `failed` (its record is gone) and `kept` (saved and not used
  now). While it connects, the page checks by itself for a few minutes. Only the TXT decides; a missing CNAME is a warning, because
  some providers hide it behind their own network. `409 domain_taken` by a company that never proved it shows the record that
  proves the domain.
- **Changing it.** Before it is proved, "Write another domain". Once it works it is removed first, because changing it would close
  the old one at once. Who removes it from the domain itself ends at the sign-in of the main address, with that session closed.
- **Paying there.** The web adds `return_host` (the name of the site, written by the server) to every call that may open the page of
  a provider, through one function (`pay` in `billing/dal/payments.ts`), so the customer comes back to the same domain with the
  session open. At the main address it is not sent.
- **HTTPS.** `compose.https.yaml` puts Caddy in front when `APP_DOMAIN` has a value. Before it gets a certificate it asks
  `GET /api/tls/allowed?domain=`, which needs no key.
- **Decisions.** A second Compose file and not a _profile_: a profile cannot take the port 3001 away nor change the variables of the
  web. The IP of the visitor travels with the shared key, derived from `TENSHI_API_KEY` when nobody wrote one. The tab icon is a
  route (`/brand/icon`) and no longer the `icon.svg` of Next.js, which would also show on the domain of a company.
- **Mock and tests.** `e2e/mock-backend/domains.ts`, with `POST /__domain {enabled, id, domain, status, dns, without}`. The names are
  `app.acme-agency.test` and `app.initech.test`, opened in Chromium with `--host-resolver-rules` (nobody edits the hosts file):
  `e2e/custom-domain.spec.ts` and `e2e/custom-domain-form.spec.ts`.
- **Backend gaps noted.** `GET /me/invitations` does not say that an invitation to a client space opens at the domain of its agency,
  so the refusal of the sign-in tells the person to open the link of that email.

## 19. Seats paid per person, texts per language and system notices (phase 2i; backend 2.1r and 2.1r.2)

The owner's rule: **a seat is the place of one person, and anybody understands what they pay at first sight.** User docs:
`docs/{en,es}/plans-and-prices.md` ("Charging per seat", "The texts in other languages"), `subscriptions.md` ("The seats") and
`notifications.md` ("The notices the platform sends by itself").

- **Who does the sums.** The backend. The web multiplies in one function, `totalFor` (`billing/seat-rules.ts`), and only for a
  preview: the card of a price ("5 people · $35 per month"), the example of the price editor and the order of a FIRST purchase,
  which the backend does not quote. Changing seats, changing plan and renewing write the numbers of a quote and nothing else.
- **The number of people.** One control everywhere, `QuantityField` (− / number / +, a `spinbutton` of 44 px), used through
  `PeopleField`. `/pricing` starts at 1. `/billing/plans` starts at the people there are now (members plus invitations), which is
  also the least, and who already pays per person starts at the seats they have. One number for all the cards, so they compare.
- **Before the account.** `?seats=` beside `?plan=&price=`, the same in the cookie `tenshi_plan` (`team:5:3`) and
  `plan_intent.quantity` on the server. `seatsFrom` reads every one of them; what is not a whole number from 1 to 100,000 is
  dropped, and the plan is kept.
- **The dialog** (`seats-dialog.tsx`) shows one sentence from `GET /me/subscription/seats/quote`: more now, more at no charge, fewer
  later, fewer now (trial). It never shows a number of an old quote for a new count. More with a charge goes to
  `/billing/checkout?kind=seats&seats=5`; the rest is confirmed there (`POST /me/subscription/seats`) with one `Idempotency-Key` per count.
  Fewer leaves `scheduled_change`, with the same Undo as a smaller plan. `409 plan_over_limit` draws `OverNotice`.
- **Inviting with no place.** `SeatOffer` (the price of one more, from the same quote) is on Members, on Invitations and in the
  sheet of the `402 seats_limit` when it brings `per_seat: true`. The form to invite is not drawn until there is a place (one
  thing to do at a time), but what happened with the invitation that took the last seat stays: its link is shown only once. With no charge the seat is applied at once; with one it goes to
  the checkout with `from=invitations` and comes back. Without `per_seat`, "Change plan" as before.
- **The console.** "Charged: per company / per person" with a live example; per person is off, with its reason, for a lifetime
  price and with the seats off; a plan with `client_workspaces` warns. An app with no companies is not asked. `per_seat` is
  always sent, because editing a price writes the whole price again. "People" in a gift is optional; "Change plan" exists only
  for a gift (`409 paid_subscription` has its own text). The metrics show the paid seats when there is at least one.
- **Texts per language.** `lib/i18n/translations.ts` (pure) and `TranslationsField` (`components/ui`) serve plans, credit packs and
  action prices. Saving sends only what changed (an empty text takes it away), so a language that is off is neither shown
  nor lost. With one active language nothing is drawn. The tab of the default language goes last and says "original text",
  because the backend does not say which language the original is written in. Every read of a name sends the language of the page (`languageHeader`), and
  the cached price list has one copy per language.
- **Roles.** The backend names the factory roles in the language of the page, so `shell.roles` is gone: the web shows
  `role_name`, or nothing when the role no longer exists.
- **System notices.** A version with `customized` other than `null` is a notice the platform sends by itself:
  `NoticePanel` instead of the form of a template. It writes the three texts, offers the `variables` of the contract as buttons,
  reads the result with their sample data and restores the original (`POST /Notification/restore`). `editable: false` has no form. Its
  type, design and sending by email are never sent. A refused variable (`unknown_variable`) is said next to its field.
- **The generator** names a screen with `title` / `x-title-plural` and the languages by their own name.
- **The sheet of a priced action** reads `credits` and `available` of the `402`: the extra read of the balance (2g.3) is gone.
- **Mock.** `e2e/mock-backend/seats.ts` (the math of the backend: 3 to 5 at the middle of the month is $7.00), `texts.ts` (language of the
  request, merge of translations, names of the roles) and `system-notices.ts`. Switches: `/__billing {perSeat: true, sub: "team" |
  "teamManual" | "teamScheduled" | "teamTrial" | "teamPrepaid", seats}`, `/__notices` and `/__metrics {paidSeats}`.
- **Tests.** `e2e/seats.spec.ts`, `e2e/translations.spec.ts`, `e2e/system-notices.spec.ts` and the specs of each area, at 1366 and 390,
  light and dark axe, a pass in pt-BR and another in ja; `e2e/real/seats.spec.ts` against the real backend.
- **Backend gaps noted.** There is no quote of a first purchase per person. The console list of subscriptions names the plans with
  their original text. There is no read of a payment by its reference.

## 20. One tab, one company, and exact money (phase 2l)

The independent review of phase 2 found screens that were not telling the truth: a tab that showed Acme and charged Globex, amounts
a hundred times too big, a form of payment that stayed blank. The rule of this phase: **the screen says on which company you act, how
much is charged and what is going to happen**, and the server holds it.

### 20.1 One document, one holder

**The problem.** One cookie holds the session of the whole browser. Olga has Acme in a tab, goes to Globex in another one, returns to the
first and presses Pay: the page said Acme and Globex paid. The same happened with an invitation, a new name or a cancellation.

**The mechanism.** Every document is drawn for somebody and says for whom: `<html data-drawn-for="account/company[/support]">` (`-`
for a visitor). `watchTab()` (`instrumentation-client.ts`) adds that mark to every request of the page to this web, with the header
`x-tenshi-drawn-for`. The proxy compares it with the session (`doorFor`, `src/lib/drawn-for/mark.ts`, pure) and decides:

| The request                                           | The mark is the one of the session | It is another one, or there is none                                                              |
| ----------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------ |
| A Server Action, a form, any write                    | goes on                            | **409 and nothing runs**. The page opens the window that says what changed                         |
| A page asked by the router (RSC)                      | goes on                            | 409: never the frame of one company with the data of another                                     |
| A whole document (typing the address, F5)             | goes on                            | goes on: it draws itself for whoever is signed in now                                            |
| A file to download (the mark is in `?drawn_for=`)     | goes on                            | a page that says why there is no file                                                            |
| The session changed between a visitor and an account  | goes on                            | 409 without the window: Next.js loads the whole page, and it is the right one                     |

**Why here.** The alternatives were: (a) each action sends the company of its screen: it protects only the ones that remember it, and
the generator writes new ones; (b) a check in `requireContext`: some actions and routes read the session without it, and they run
some code before; (c) the company in the address (`/acme/billing`): it moves every route, link and return address of the product; (d) a
cookie with the company of the tab: cookies belong to all the tabs. The proxy sees everything before any code runs, so an action nobody has written yet is
already behind the door. The company is compared, and not the id of the session: a session that was renewed is the same person in the
same company.

**What keeps it.** `src/lib/proxy/drawn-for.test.ts` walks the file system: every file of actions and every route handler has to be
refused with the mark of another company, and the few GET routes that belong to nobody are a closed list. A file to download outside
`FILE_ROUTES` fails there.

**The comfort.** The tabs tell each other (`BroadcastChannel`) and ask when they come back to the front (`GET /api/drawn-for`), so the window
(`OtherTabDialog`) almost always shows before anything is pressed: «You switched to Globex in another tab», **Continue in Globex** and
**Back to Acme**. The way back keeps the page with what was typed, and is offered only when the person can still enter. It also says
a closed session, another account, and a support visit that started or ended. It cannot be dismissed: under it there is a page of
another company. At the own domain of a company it works the same (each address has its own cookie and its own tabs). An account
with one company, or an app without companies, never meets it.

**The trap.** The web read `org_id` of the token, a name only the mock wrote; the backend writes `id`, `org`, `org_role` and
`sup`. The mark is made of the real ones, and the mock signs them now. The names live in one constant (`CLAIM`, `src/lib/session/claims.ts`)
whose type the mock and the tests sign with, so a name the backend does not have does not compile.

**Without a page.** A file opened from outside (the link of an email, a bookmark, the address bar: the browser says so in `Sec-Fetch-Site`)
has no mark and is served for the session, as any document: no screen promised another thing. A write with no mark is always refused.

**What the page asks by itself** (the count of the bell and the balance of the top bar, once a minute) uses `peekContext`, which never takes
the person anywhere. A question that left a moment before the session changed in another tab comes back with the old token refused; going
to sign in there lost what the person was typing, with their session alive. `requireContext`, which does go to sign in, is for what
the person does.

**The key of a payment** belongs to one purchase of one company: the slot that remembers an attempt (`attemptSlot`) includes the mark.

### 20.2 The decimals of a currency

One table, `src/lib/i18n/currency.ts`, equal to `Money.ts` of the backend: none for BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX UYI VND VUV
XAF XOF XPF, three for BHD IQD JOD KWD LYD OMR TND, two for the rest. `Intl` follows another list (it gives COP, IDR and HUF none), so it
only writes the symbol and the separators, with the decimals it is told. Everything that converts or writes an amount goes through
`currencyDecimals` and `formatMinorUnits`. A typed separator that is not the one of the language, followed by three digits, is always of thousands.

### 20.3 Every way to the checkout is a new document

The policy that lets the form of the provider draw belongs to the document that was loaded. From the plans, the credits or a notice the
router changed the page without a new document, and the form stayed blank until F5. Two layers: `CheckoutLink` is the only way to
write that address (a test looks for any other), and the proxy answers 409 to the router when it asks for a checkout page from a document
without the policy (`data-pays`), which makes Next.js load it whole. The second one covers back, forward and the redirects of an
action. No other page opens the sources of a provider.

### 20.4 The rest

- **Free days** are written where the button gives them (`givesTrial`), in `/billing/plans` and in `/pricing` with a session.
- **The first screen** proposes one thing with a button (`features/home/first-step.ts`): the first of the list of its area the person can
  open. The text about replacing this page is in the docs, not on the screen.
- **The tab title** of the session is signed with the name of the brand of the company.
- **Buttons** never cut their words: `button.tsx` lets a long label take two lines and the button never be narrower than its longest word.
- **An unknown name** spends the budget of its IP address, and the page of `unavailable` answers 503 ([spec 020, section 8](020-security.md)).
- **A credit or a discount** is written with its sign by one function (`lowered`), in the order, the dialog and the receipt.
- **Search engines** may show `/pricing`, `/terms`, `/privacy`, `/register` and `/sign-in` of the main address (`publicPage`, a closed list in a
  test). The rest stays `noindex`.
- **Clients of an agency:** to search or filter, the web reads all of them (200 at a time) and pages the result itself. The contract has
  no search there; when it does, `loadEveryClient` goes away.
- **The cards of the plans** line up by how many there are (`planColumns`): none alone in the last row. They count the width of their place
  (container queries), not the one of the screen.
- **The editor of a notice** opens in the language of the reader; a translation opened from its row, in its own (`openingLanguage`).
- `/platform/*` for who is not of the platform stays as spec 030 says: 200 with "no access", and no data.

## 21. The screen says the money first (phase 2l, part 2; backend 2.1v)

The rule of section 20 applied to every amount: **what is charged is asked to the backend before anybody presses, and written as it
comes.** The web has no sum of money left in the checkout.

### 21.1 A purchase is quoted

`loadPurchase` (`features/billing/checkout-purchase.ts`) asks `GET /me/subscription/quote` with the seats and the coupon of the address, and
`orderOfPurchase` writes it: price, coupon with its code, balance, period, total, and in a trial the day and the amount of the first
charge. The provisional total of the plans («5 people · $35») is still the web's: there is nobody to quote for.

- **The coupon of a purchase lives in the address** (`&coupon=`). Applying it checks the code (`GET /me/coupons/quote`, for the reasons) and
  asks the page again, so the order, the total and the button cannot disagree. Discarded: keeping it in the form and correcting the total
  there, which is how two numbers of the same screen came apart.
- **One coupon per charge**, the ones of the account first: with one that already lowers the order there is no field. On a renewal the code is
  redeemed when it is applied (`POST /me/coupons/redeem`); `renew` sends no code any more.
- A coupon the backend refuses, or that takes nothing off, is dropped and said; the order is drawn without it.
- A trial that is not there any more is never turned into a payment: back to the plans.
- The quote needs the right to pay, so who does not have it sees whom to ask and no order.
- **A pack of credits** has its own quote (`GET /me/credits/packs/{id}/quote`, in `dal/pack-order.ts`): price, coupon already redeemed and
  total. The balance never pays a pack. Its name comes from the packs on sale, so both are asked at once. There is no field to type a
  coupon: it is redeemed in My payments, whose list says for which plans each one is (`limited_to_plans`).
- **With a live subscription, what does not renew is bought** (`isBoughtAnew`): the backend changes only between recurring prices, so a
  prepaid or lifetime price on either side goes through the purchase, and takes the place of the plan there was. The order says it
  (`takesPlace`), and what is left of that plan: balance, nothing (it was for life) or nothing to speak of (a trial, a late payment). The
  quote does not say how much the balance will be, so no number is written. `renews_current: true` replaces nothing.
- **The day a plan is paid until has one rule** (`paidUntilOf`): `ends_at`, else nothing for a plan for life, else the end of the period.
  The backend counts months inside a plan paid once, and the answer of a purchase carries no price, so the order says it (`paidOnce`):
  no «until» after paying, and no «renews by itself» beside a way of paying.
- **A plan paid for life is the current one in every card** (`isForLife`). Bought in another tab a moment ago, the backend answers
  `409 lifetime_plan` and the checkout says it in one sentence.

### 21.2 Nothing to pay, nothing to ask

`dueNow` of an order has three values, and the screen follows them: an amount (ways to pay and the button with it), `0` (no way of paying;
the attempt goes with `provider: null`) and `null` (nothing to pay here: bought a moment ago, or charged by itself; no button). The backend
answers `payment: null` when nothing was charged, and the success says «Nothing was charged». If it was not free after all it answers `400`,
and the page says that nothing was charged and leads to the subscription.

### 21.3 The next charge

`nextPaymentOf` (`subscription-rules.ts`) turns `next_charge` and its `charged_by` into one sentence: by itself (with the card), on its way, tried
again, by hand, late, or nothing to pay. After **resuming**, the subscription is read again: a provider that had already ended it does not
charge any more, and then `/billing?resumed=1` offers to pay the next period at once instead of on the day of the notice. The `502` of a
provider that did not answer says that nothing changed. `renews_automatically` is no longer read for the button to pay: `mayPayNow` draws it, here and at the
checkout, and only for what nobody else charges:

| `charged_by`   | Not late                          | Late (`past_due`)                                                                                         |
| -------------- | --------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `customer`     | Pay now, when the notice arrives  | Pay now                                                                                                   |
| `saved_method` | No button: charged on its day     | Pay now, with any way but the transfer while a retry is left (`atOnce`), and the day the card is tried     |
| `provider`     | No button                         | No button: `/renew` refuses it, and the provider would charge the same period again                       |
| `none` | No button: the coupon or the balance covers it all, and it renews by itself | Nothing is asked: no notice |

Paying by hand clears the late state (`active`, `past_due_since: null`) and moves the end of the period; the job claims a retry only while the
subscription is `past_due`, and the charge reads it again and stops when its period has not ended, so the card is not charged too. A payment that
still **waits** does not stop a retry: that is why the transfer is left out. The banner of the app leads to the subscription, and offers to pay
by itself (`toPay`) only when no retry of the card is left. The contract has no call to change the card: paying with a new one is how it changes.

**The balance** (`owner_credit`) is said in the subscription with what it is for. It promises to come off the next payment only when the backend
already took it off in `next_charge.credit`: a provider that charges by itself charges its full price.

### 21.4 A payment that is not decided

- `pending` or `requires_action` with a `failure_reason` is a refused **try**, not an end: the return page has the view `retry`, and the detail of
  the payment says it beside the way to go on.
- `cancelPaymentAction` answers how the payment **ended**: `canceled`, `charged` or `unknown` (a 409 is read from the payment). Only the first
  one brings the form back; the others open the page that follows that payment.

- A payment that went through **too late** to change the plan becomes balance. The contract does not mark the payment, so the return page
  says the balance (`OwnerBalance`) with the good news whenever there is one.

### 21.5 Every price on sale can be found

`waysOf` (`plan-rules.ts`) gives the options of the selector of `/pricing`, of **Choose a plan** and of the preview of the editor: every way of
paying of the active prices above 0 (`wayOf` is its key: type, period and how many), only when one plan has two or more. Order: monthly, yearly,
other recurring, prepaid, for life; the shortest first. `priceFor` gives the price of a card for that key, else the first one of the plan in the
same order (before, a price that does not renew went first, because nothing else led to it). Up to three options are buttons; more are a list, at
every width. What a card says (trial, seats, button, address) comes from that price. The backend lets a plan have two active prices with the same
way of paying: they are one option and the first is shown.

### 21.6 One time zone

`src/messages/request.ts` gives next-intl the `billing.timezone` of the capabilities, once per request, so every date of the web, on the
server and in the browser, is the one of the emails and the receipts. A day typed by the platform (the end of a gift, a filter, the life of a
coupon) starts and ends in that zone too (`src/lib/i18n/day.ts`). Without it, or with a name this server does not know: the zone of the
server. The file left `src/lib` because it joins the texts and the capabilities of the features, and `lib` does not import them.
