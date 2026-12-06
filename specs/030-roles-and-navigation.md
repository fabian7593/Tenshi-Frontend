# Roles, areas and navigation

## 1. Who uses the web

Tenshi has a **platform role** for every user and, in multi-tenant mode, a **role inside each organization**
(`org_role` in the token). The web reads both from the backend; it never compares role ids.

| Role                                                                 | Single mode (one company)                                                            | Multi-tenant mode (many companies)                                                                                                                      | Lands on                              |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| **Super admin** (`system_key: super_admin`)                          | The owner of the SaaS: everything                                                    | The owner of the SaaS: the **only** role that sees and manages every organization                                                                       | Platform                              |
| **Admin** (`system_key: admin`)                                      | Helper of the super admin: users, plans, payments, content (everything except roles) | **Admin of its organization only**: members, invitations, roles inside it, its billing and settings. It never sees another organization                 | Single: Platform. Multi: Organization |
| **Owner of an organization** (`org_owner`)                           | —                                                                                    | Creates the organization. Everything an admin does, plus deleting the organization, transferring ownership and managing its admins. There is always one | Organization                          |
| **Client or member** (`client`, or any role the super admin creates) | Uses the product                                                                     | Uses the product inside its organization                                                                                                                | Workspace                             |

No extra role is seeded: a project that needs another one (for example a read-only auditor) creates it as super admin
with the roles screen. The backend changes that make the admin an organization role in multi-tenant mode are in
[080-backend-2.1.md](080-backend-2.1.md), item 4.

## 2. Areas

| Area         | Route       | Shown to                                           | Contents (by phase)                                                                                   |
| ------------ | ----------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Workspace    | `/app`      | Everyone after sign-in                             | Home; the features of the modules the role can use                                                    |
| Organization | `/org`      | Multi-tenant: owner and admin of the organization  | Members, invitations, roles of members, billing of the organization, settings                         |
| Platform     | `/platform` | Super admin (both modes); admin (single mode only) | Users, roles and permissions, organizations, plans, payments, credits, audit, jobs, webhooks, modules |
| Account      | `/account`  | Everyone                                           | Profile, password, 2FA, sessions, connected accounts, preferences, privacy                            |

The areas are sections of **one** sidebar (on phones: the bottom tab bar plus "More"), not separate apps. A user who
belongs to several areas sees several sections; a client sees only the Workspace and the Account.

## 3. Session context

At sign-in and once per request (cached per request) the web reads the context of the session:

```ts
type SessionContext = {
  user: { id: string; email: string; name: string };
  role: {
    code: string;
    name: string;
    level: number;
    systemKey: "super_admin" | "admin" | "client" | "owner" | null;
  };
  organization: { id: string; name: string; role: string } | null; // multi-tenant only
  permissions: ReadonlyMap<string, "all" | "own">; // "user.get_all" → "all"
  ui: ReadonlySet<string>; // "ui.organizations"
  modules: ReadonlySet<string>; // modules that are on
  tenancy: "single" | "multi";
  locale: string;
  theme: "light" | "dark" | "system";
};
```

It comes from `GET /me/context` (Tenshi 2.1, see [080-backend-2.1.md](080-backend-2.1.md)).

Helpers on the server: `can("user.get_all")`, `canAny([...])`, `hasModule("billing")`, `hasUi("ui.plans")`. A page
that the user cannot open answers the "no access" state; a Server Action answers `forbidden` before calling the
backend.

## 4. Menu entries come from the features

Each feature declares its entries in `features/<module>/nav.ts`; the generator writes them from the `x-permission`
and `x-role-module` fields of the OpenAPI document.

```ts
export const nav: NavEntry[] = [
  {
    id: "platform.users",
    area: "platform",
    labelKey: "users.nav.title",
    icon: "users",
    href: "/platform/users",
    module: "users",
    requires: { anyOf: ["user.get_all"] },
    order: 10,
    mobile: "more", // "tab" (bottom bar, at most 4) or "more"
  },
];
```

The shell joins the entries of every feature, drops the ones whose module is off or whose permissions the user lacks,
groups them by area and sorts them. **The same filter runs on the server for the page**, so a hidden entry is also a
closed door.

**Tabs inside a page (`parent`).** When one page holds several tabs (the company page: Members, Invitations, Roles,
Settings), the menu shows **one** entry and the tabs live inside the page. Each tab is still an entry, with
`parent` set to the id of the menu entry:

```ts
{ id: "org.members", area: "org", labelKey: "organizations.nav.members", icon: "users",
  href: "/org/members", requires: { anyOf: ["organization.member_read"] },
  order: 10, mobile: "more", parent: "org.home" }
```

- The menu and the phone tab bar leave it out; the parent entry stays lit on every tab (and the pages under it).
- The command palette (Ctrl/Cmd + K) still lists it, after its parent, if the user may open it.
- Its `requires` and `visible` still close its own page: without `organization.member_read`, `/org/members` answers
  "no access" even though the company entry is visible.

Which one do I pick? A screen people open every day on its own goes in the menu (no `parent`). Screens that are parts of
one place (the people, the invitations and the settings of a company) are tabs of that place (`parent`).

## 5. Organization switcher

In multi-tenant mode the top bar shows the active organization and the others of the user
(`GET /me/organizations`). Switching calls `POST /me/organization`, which ends the old session and returns new
tokens; the web replaces the cookie and reloads the context. The last organization used is entered at sign-in. The
super admin also gets "All organizations" (the platform view).

## 6. Rules

1. Hiding is comfort, not security: pages and actions check again on the server.
2. A `scope: "own"` permission shows only "my" items (for example "my documents"), never the list of everyone.
3. Destructive actions ask for confirmation; irreversible ones (delete an organization, transfer ownership) ask for
   typed confirmation, like the backend scripts.
