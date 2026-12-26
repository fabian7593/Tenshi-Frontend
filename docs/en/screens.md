# Map of all the screens

Every screen of the app, who opens it and the guide that explains it. A screen only shows to who has its permission, and
only when its module is on: do not worry if you do not see all of them.

The menu has three parts, one for each kind of person:

- **Workspace**: the people who use your product.
- **Company**: who runs a company, your customer.
- **Platform**: you, who run the SaaS.

And **Account**, that everybody has.

## Workspace

| Screen                  | Address          | What it is for                                     | Guide                                                                             |
| ----------------------- | ---------------- | -------------------------------------------------- | --------------------------------------------------------------------------------- |
| Home                    | `/app`           | The start: a card for each part the person may use | [The menu, its groups and the modules](menu-and-modules.md)                       |
| Your screens            | `/app/<table>`   | What you generate from your own tables             | [Generator and skills](generator.md)                                              |
| Chat                    | `/ai/chat`       | Ask the AI, with files and sources                 | [AI: chat, levels, plans and monthly caps](ai.md)                                 |
| Sources                 | `/ai/sources`    | The files the AI answers from                      | [AI: chat, levels, plans and monthly caps](ai.md)                                 |
| Agents                  | `/ai/agents`     | The AI does a task in several steps                | [AI: chat, levels, plans and monthly caps](ai.md)                                 |
| Tasks                   | `/ai/tasks`      | Ready-made requests, in cards                      | [AI: chat, levels, plans and monthly caps](ai.md)                                 |
| Runs                    | `/ai/runs`       | What each agent did                                | [AI: chat, levels, plans and monthly caps](ai.md)                                 |
| Reports                 | `/reports`       | Reports made with the data of the app              | [Reports](reports.md)                                                             |
| Scheduled               | `/schedules`     | What runs by itself at an hour                     | [Scheduled: tasks and reports by themselves](schedules.md)                        |
| My tasks                | `/tasks`         | The long work this person started                  | [Background tasks: "My tasks" and the tasks of the platform](background-tasks.md) |
| Chat for your customers | `/customer-chat` | The conversations of the customers of the company  | [The chat for the customer of your customer](customer-chat.md)                    |

## Company

| Screen                  | Address              | What it is for                                                    | Guide                                                                                            |
| ----------------------- | -------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Company                 | `/org`               | The state of the company                                          | [SaaS shapes, companies and roles](saas-and-roles.md)                                            |
| Members                 | `/org/members`       | The team: its roles, suspend and remove                           | [SaaS shapes, companies and roles](saas-and-roles.md)                                            |
| Invitations             | `/org/invitations`   | Invite by email                                                   | [SaaS shapes, companies and roles](saas-and-roles.md)                                            |
| Roles                   | `/org/roles`         | What each role of the company may do                              | [SaaS shapes, companies and roles](saas-and-roles.md)                                            |
| Subscription            | `/billing`           | The plan, change it, cancel it, what was used, cards and receipts | [The subscription](subscriptions.md)                                                             |
| Credits                 | `/credits`           | The credits of AI and buying more                                 | [Credits: the wallet, the packs, the price of each action, the rates and the adjust](credits.md) |
| AI                      | `/org/ai`            | Who may spend AI, and how much each month                         | [AI: chat, levels, plans and monthly caps](ai.md)                                                |
| Brand                   | `/org/brand`         | Logo, color and web address of the company                        | [Company brand and the agency with client spaces](branding-and-agency.md)                        |
| Clients                 | `/org/clients`       | The client spaces of an agency                                    | [Company brand and the agency with client spaces](branding-and-agency.md)                        |
| Team access             | `/org/team-access`   | Who of the agency enters which client                             | [Company brand and the agency with client spaces](branding-and-agency.md)                        |
| Chat for your customers | `/org/customer-chat` | Put the chat on the website of the company                        | [The chat for the customer of your customer](customer-chat.md)                                   |
| Webhooks                | `/org/webhooks`      | Send the events of the company to another system                  | [Webhooks: connect your SaaS to anything](webhooks.md)                                           |
| Company settings        | `/org/settings`      | The name, hand the company over, close it                         | [SaaS shapes, companies and roles](saas-and-roles.md)                                            |

## Platform

| Screen              | Address                   | What it is for                                                             | Guide                                                                                            |
| ------------------- | ------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Overview            | `/platform`               | The state of the whole SaaS                                                | [The menu, its groups and the modules](menu-and-modules.md)                                      |
| Users               | `/platform/users`         | Everybody with an account. [Below](#users)                                 |                                                                                                  |
| Companies           | `/platform/organizations` | Your customers: plan, state, enter as support                              | [SaaS shapes, companies and roles](saas-and-roles.md)                                            |
| Roles               | `/platform/roles`         | The roles of the platform and what each one may do                         | [SaaS shapes, companies and roles](saas-and-roles.md)                                            |
| Audit log           | `/platform/audit`         | Who did what, and when. [Below](#audit-log)                                |                                                                                                  |
| Plans               | `/platform/plans`         | What you sell, with its prices and limits                                  | [Plans and prices](plans-and-prices.md)                                                          |
| Subscriptions       | `/platform/subscriptions` | Who has which plan                                                         | [The payments and coupons of the platform](platform-payments.md)                                 |
| Payments            | `/platform/payments`      | Every charge, and refunds                                                  | [The payments and coupons of the platform](platform-payments.md)                                 |
| Coupons             | `/platform/coupons`       | Discounts                                                                  | [The payments and coupons of the platform](platform-payments.md)                                 |
| Business metrics    | `/platform/metrics`       | How much comes in each month and who leaves                                | [The business panel:](business-metrics.md)                                                       |
| Contacts            | `/platform/leads`         | Who wrote in your public page                                              | [The landing page](landing.md)                                                                   |
| Credit packs        | `/platform/credit-packs`  | The packs you sell. Next to them, their rates and the price of each action | [Credits: the wallet, the packs, the price of each action, the rates and the adjust](credits.md) |
| AI models           | `/platform/ai`            | Which models answer, and their exam                                        | [AI: chat, levels, plans and monthly caps](ai.md)                                                |
| AI usage and margin | `/platform/ai/usage`      | What the AI costs you, by company                                          | [The use and the cost of the AI](ai-usage.md)                                                    |
| AI prompts          | `/platform/ai/prompts`    | What the AI is told                                                        | [The prompts of the AI and the search by meaning](ai-prompts.md)                                 |
| AI tools            | `/platform/ai-tools`      | What a connected assistant may do                                          | [AI tools:](ai-tools.md)                                                                         |
| Email               | `/platform/email`         | If the email works, and announcements                                      | [Email and announcements](email-and-announcements.md)                                            |
| Notification        | `/platform/notification`  | The texts of the notices                                                   | [Notifications: the bell and the texts you write](notifications.md)                              |
| Files               | `/platform/files`         | The files of everybody                                                     | [Files and imports: the upload tray, the "Import" button and the storage](files-and-imports.md)  |
| Lists               | `/platform/lists`         | The options of the lists of your forms                                     | [The lists of options](lists.md)                                                                 |
| Background tasks    | `/platform/jobs`          | What is running and what failed                                            | [Background tasks: "My tasks" and the tasks of the platform](background-tasks.md)                |
| Webhooks            | `/platform/webhooks`      | Send the events of the SaaS to another system                              | [Webhooks: connect your SaaS to anything](webhooks.md)                                           |
| Logs                | `/platform/logs`          | The errors, to find what happened to a customer                            | [Logs, cache and feature flags](logs-cache-and-flags.md)                                         |
| Cache               | `/platform/cache`         | Empty what is saved for speed                                              | [Logs, cache and feature flags](logs-cache-and-flags.md)                                         |
| Feature flags       | `/platform/flags`         | Open a feature to some people first                                        | [Logs, cache and feature flags](logs-cache-and-flags.md)                                         |
| Modules             | `/platform/modules`       | Turn each part of the SaaS on or off                                       | [The menu, its groups and the modules](menu-and-modules.md)                                      |

### Users

Who: the roles of the platform that may list users, for example the super admin.

| You want to                                  | Do this                                                                                                           |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Create an account                            | **New user**: name, email and role. The person gets an email with a link to choose the password; it lasts one day |
| Stop somebody from signing in                | **Deactivate**. Their sessions close at once and nothing is deleted. **Activate** brings them back                |
| Give another role                            | Open the person and press **Change the role**. Their sessions close, and they sign in again with the new one      |
| Close a session, for example of a lost phone | Open the person, **Sessions**, and **Close** or **Close all sessions**                                            |
| Delete an account                            | **Delete**. It asks to type a confirmation, because it does not come back                                         |

You cannot change the people at your level or above, nor give a role higher than yours. To suspend a whole company, use
**Companies**.

### Audit log

Who: the roles with the permission `audit.get_all`.

It answers "who did this, and when". Search by a person, choose a topic (sign-ins, roles, companies, payments, the AI) and
the dates. Press a line to see all of it: the person, the internet address, and what changed. Nobody can edit it or delete
a line from the app.

For an error that a customer had, look in [Logs](logs-cache-and-flags.md) instead: the audit keeps what people did, and
the logs what the program did.

## Account

| Screen                | Address                  | What it is for                                                                              | Guide                                                               |
| --------------------- | ------------------------ | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Profile               | `/account`               | Name, photo, phone, email and what emails to get                                            |                                                                     |
| Security              | `/account/security`      | Change the password and turn on the second step with an app of the phone                    |                                                                     |
| Sessions              | `/account/sessions`      | The devices where the account is open. Close one, or all the others                         |                                                                     |
| Connected accounts    | `/account/connected`     | Sign in with Google and others. Module `oauth`                                              |                                                                     |
| Companies             | `/account/companies`     | The companies of the person, and the invitations waiting. Only with `TENANCY.MODE: "multi"` | [SaaS shapes, companies and roles](saas-and-roles.md)               |
| Preferences           | `/account/preferences`   | Language, light or dark, and formats                                                        | [Languages](languages.md)                                           |
| Notifications         | `/account/notifications` | What notices to get, and how                                                                | [Notifications: the bell and the texts you write](notifications.md) |
| Privacy               | `/account/privacy`       | Download my data, what I accepted, and delete my account                                    |                                                                     |
| AI usage              | `/account/ai`            | How much AI this person used. Module `ai`                                                   | [The use and the cost of the AI](ai-usage.md)                       |
| What the AI remembers | `/account/memory`        | Read and delete what the AI keeps about the person                                          | [What the AI remembers (memory across conversations)](ai-memory.md) |
| Connect your AI       | `/account/connect-ai`    | Use the app from Claude and other assistants. Module `mcp`                                  | [Connect your AI:](connect-your-ai.md)                              |
| Webhooks              | `/account/webhooks`      | Send the events of the person to another system. Module `webhooks`                          | [Webhooks: connect your SaaS to anything](webhooks.md)              |

**The second step.** In **Security**, the person reads a square code with an app such as Google Authenticator and types its
6 digits. The app then gives some recovery codes: they are for the day the phone is lost, so they must be saved.

**Deleting the account.** In **Privacy**, the person types their email, and the password or a code of the app. The personal
data is erased and it cannot be undone. The one who owns a company with a team hands it over or closes it first.

## Without signing in

| Screen                                  | Address                 |
| --------------------------------------- | ----------------------- |
| Your public page, if you turned it on   | `/`                     |
| Plans and prices                        | `/pricing`              |
| Sign up and sign in                     | `/register`, `/sign-in` |
| Forgot the password                     | `/forgot-password`      |
| Terms and privacy                       | `/terms`, `/privacy`    |
| The chat of a company for its customers | `/c/<key>`              |
