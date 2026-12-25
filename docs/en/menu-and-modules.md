# The menu, its groups and the modules, `/platform/modules`

A SaaS grows: the platform menu of a new Tenshi already has about twenty entries. So the menu folds into groups, and
anything that is off is simply not there.

## The groups of the menu

The platform menu (the super admin) has five groups. Each one folds, and the menu remembers it for each person (a
cookie, for one year):

| Group        | What is inside                                                                                                 |
| ------------ | -------------------------------------------------------------------------------------------------------------- |
| People       | Users, roles, companies                                                                                        |
| Business     | Plans, subscriptions, payments, coupons, credits, metrics                                                      |
| AI           | The AI, its prompts, its usage, the search                                                                     |
| Operations   | Background tasks, files, lists of options, email and notifications, audit, logs, cache, feature flags, modules |
| Integrations | Webhooks, AI tools                                                                                             |

Three rules keep it calm:

- **A group with one entry shows the entry alone**, and an empty group does not show.
- **The group that holds the page you are on never folds**, so you always see where you are.
- **Technical things live in Integrations**, like the section for developers of the big products: a person who does
  not need them never meets them.

The menu of a company has one group, **Integrations**: its webhooks and **Connect your AI** (whether its people may
connect their own assistant). Its owner and admins see it; the rest of the team does not.

Ctrl+K finds every screen, so nobody has to learn the menu: also the tabs inside a page, like **Security** or
**Preferences** of the account. A page that is a tab of another is declared with `parent` (for example
`parent: "account.home"`), so the search finds it by its own name. When the menu is longer than the screen, it scrolls by
itself to the page that is open.

**For developers.** An entry says its group in its `nav.ts` with `group` (`people`, `business`, `ai`, `operations`,
`integrations`); an entry without one shows before the groups. The names of the groups are `shell.groups` in the texts.

## The modules: read only

**Platform › Operations › Modules** lists every part of the application and whether it is on, since when, what it
needs, and whether its data is kept while it is off. It is read only: whoever builds the application turns the modules
on and off in its configuration, and the change works without a restart. The backend guide "Who decides what" explains
why, with the four levels (the project, the super admin, a company, a person).

| What the page says | What it means                                                                   |
| ------------------ | ------------------------------------------------------------------------------- |
| On                 | It works now. Its screens show to the people whose role allows them             |
| Off                | It does not exist for anyone: no menu, no page, no API. Its data stays          |
| On after a restart | It was turned on after the application started; it works after the next restart |
| Not used here      | It only works in a SaaS with companies, and this one works without them         |
| Always on          | A part of the core: the configuration cannot turn it off                        |

Who sees it: the super admin (the permission `module.read`). The admin of a company never does.

## Off means nowhere

When a module is off, the web does not show it: not in the menu, not in Ctrl+K, no button, and its page answers "Page not found" (404), as if it never existed.
Each menu entry says its module (`module` in its `nav.ts`), and the web hides it when the backend says the module is
off. The web never turns anything on by itself.

Two checks keep it true:

- `src/features/switches.ts` lists every module of the backend with the screens it brings. Its test fails when a menu
  entry does not say its module, or names one that is not in the list.
- `e2e/switches.spec.ts` turns each module off in the test backend and checks the menu, Ctrl+K and the page.
