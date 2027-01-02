# Changelog

All notable changes to Tenshi Frontend are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/). A version of this web goes with the same version of [Tenshi Backend](https://github.com/fabian7593/Tenshi-Backend).

## [Unreleased]

## [2.5.1] - 2027-01-01

The browser tests pass in a project with its own main language, its own landing and its own words, and the guides and the skills know 2.5. The app is the one of 2.5.0, and it works with Tenshi Backend 2.5.0 too.

### Changed

- **The skills know 2.5.** `tenshi-frontend-landing` tells a newsletter from a waiting list, and says what "Not on sale yet" asks for. `tenshi-frontend-review` and `AGENTS.md` ask each new browser test to read the languages and the landing of the project (`e2e/project.ts`), and to check the gallery of templates before a version is published. `tenshi-frontend-ui-check` looks at the sign-up with the newsletter on and off.
- **The guides ask for a backend 2.5 or newer.** They still said 2.2.

### Fixed

- **The browser tests read more of your project** (`e2e/project.ts`): its main language, and whether it has a landing, from `tenshi-frontend-config.json` and not only from the variables. With `LANDING.ENABLED` in the file, the tests of an app without a landing ran and failed.
- **You can say the news in your own words without breaking a test.** The tests read those sentences from the messages of your project. ([Testing](docs/en/testing.md#end-to-end-tests))
- **The gallery of templates is checked against the looks of 2.5.** Its pictures are the same; the mark that says which code they were taken with was the one of 2.4.

## [2.5.0] - 2027-01-01

It needs Tenshi Backend 2.5.0. Everything new is off until you turn it on in the backend.

### Added

- **The newsletter** (`EMAIL.NEWSLETTER.ENABLED` of the backend): the box "I want to get news and offers by email" in the sign-up, never ticked; one question, once, for who came in with Google or had an account from before; and how many people are subscribed in the Email screen, also while you write an announcement. ([The newsletter](docs/en/email-and-announcements.md#the-newsletter-news-only-for-who-says-yes))

### Changed

- **The Notifications screen lists only the notices your app can send.** Without companies, credits or domains of customers, theirs are not there.
- **Features in stages lists only your features in stages.** What a plan gives is seen and changed in the plan.

### Fixed

- **A plan that nobody can pay yet says «Not on sale yet».** With no payment provider on, its button led to a sign-up and then to a page with nothing to press. The free plan and the free days with no card work as before.
- **Who has a plan goes to the app when they sign in**, not to «Choose a plan» for a plan they looked at days ago.
- **The menu marks where you are also in the pages inside a section**, and only one entry at a time.
- **The browser tests read the languages and the landing of your project** (`e2e/project.ts`). They asked for the five languages and the sample texts of Tenshi.

## [2.4.2] - 2026-12-27

It needs Tenshi Backend 2.4.2.

### Fixed

- **On a phone, the theme and the language are chosen inside the account menu.** They opened at its side: part of the list was out of the screen, and a tap could sign the person out. Now the options open under the item. The same for the size and the download of a chart in Reports.
- **The page to pay is not wider than a phone** when the name of a payment method or a test card is long.
- **The menus mark the theme people see.** With `THEME.MODE` at `light` or `dark`, who had not chosen a theme saw “System” marked, and signing in replaced the theme of the app with the one of the device.
- **The notices of a plan limit say what to do** (“Change your plan to keep going”) instead of promising “more room”, which makes no sense for messages, people or analyses.
- **`npm run messages` and the tests check the languages of your project** (`I18N.LOCALES`), as the guide says. They asked for the five languages of Tenshi, also in a project that uses two.

### Changed

- **A longer menu than the screen scrolls inside.**
- **For your own menus**, `DropdownMenuChoices` of `@/components/ui` opens its options under the item. Use it instead of a submenu.

## [2.4.1] - 2026-12-26

It needs Tenshi Backend 2.4.1.

### Fixed

- **Handing a company over says what happens to the saved card.** The window of Members, and the one an agency uses for a client space, say that the card of whoever leaves is taken out, until when the plan goes on and who pays it from then on.

## [2.4.0] - 2026-12-26

It needs Tenshi Backend 2.4.0. The screens do not change: what changes is the installation with Docker and the guides.

### Fixed

- **Docker Compose gives the backend all its secrets.** The encryption keys and the keys of payments, email and AI go in `../backend/.env.production`; before, Compose had no place for them.
- **The payment provider, the email service and connected assistants reach the backend** at your address: Caddy opens `/payments/webhooks/`, `/email/webhooks/` and `/mcp`, and nothing else.
- **The button to sign in of the emails opens your address**, not `localhost`: Compose writes `COMPANY.LOGIN_URL` too.
- **The files people upload are kept** in the volume `backend-files` when the container changes.

### Docs

- [Map of all the screens](docs/en/screens.md), how to turn the AI on, which kind of screen to generate, and four steps to install from zero.

## [2.3.0] - 2026-12-26

It needs Tenshi Backend 2.3.0, which also works on PostgreSQL and SQL Server. The app itself does not change: this version only goes with the one of the backend, because both are downloaded with the same number.

## [2.2.0] - 2026-12-25

It needs Tenshi Backend 2.2.0.

### Added

- **The landing page of your SaaS** (`LANDING`, off by default). `/` shows it to who has no session: four kinds, each with its own look (people buy alone, ask for a demo, try the AI, or join a waiting list), with your brand, your real plans, light and dark, and an address per language for the search engines. The words are in `content/landing/`. `npm run tf -- landing --type=<kind>` turns it on, and `init` asks for it (`--landing=`). ([The landing page](docs/en/landing.md))
- **The skill `tenshi-frontend-landing`** asks what you sell and to whom, recommends a kind and writes the words with you. It never invents customers, numbers or opinions.
- **Platform › Contacts.** Who asked for a demo or joined the waiting list, with a status and notes. It needs the module `leads` of the backend.
- **Platform › Lists.** Whoever runs the SaaS edits the options that the forms offer (the kinds of a pet, the reasons of a visit) without a new version: add one with only its name, say it in each language, move it with the arrows or the keyboard, rename it and remove it. What already has a removed option keeps it and still shows its name. ([The lists of options](docs/en/lists.md), with "Which one do I choose?")
- **The generator draws a field of a list** (`kind:list=PET_KIND` in the backend, `x-list` in the contract): the form chooses by name, and the list, the detail and the filter show the name in the language of the reader, never the code.
- **The generator proposes where a screen goes.** A table where each company or each person has its own rows goes to the work area, not to the one of the platform (`x-rows` in the contract).
- **A generated screen has its own icon** (`--icon=paw`), with 14 new ones for the things of a business, and its card in the home says what it is for.
- **The generated lists filter** by the fields with options, fixed or of a list, that the backend lets them filter by.
- **An approval says what the AI read before it asked**: a text from outside (the web, another service), or one that tries to give it orders. The warning is over the exact action and its values, in the five languages.

### Fixed

- A field called like something of the generated form (`state`, `action`, `top`) no longer gives a screen that does not compile.
- A generated list shows its five columns from 1280 px. On a laptop it hid two of them with room to spare.
- What is empty in a generated list shows a line (—) instead of a gap, and the date of the last change is not one of its first columns.
- The title of a generated detail is never a code or an id: when the first column is one, it takes the first text.
- A plan with one of something says "Up to 1 person", not "1 people". Your own limits do it too: write their name in `billing.card.metrics` with its singular and its plural.
- `npm run messages` no longer takes a word of a plural (`one {person}`) for an argument, and an argument inside an option counts.
- The plan that stands out says **Recommended**, not "Most chosen": a SaaS that has just opened has nobody who chose it.
- A side panel gives the focus to its first field, like the windows already did: the help of the first (i) no longer opens by itself over what you came to read. When it closes, the focus goes back to what opened it, and not to the top of the page.
- Escape closes the window at the first press, also right after passing over an (i) with the Tab key: its note no longer takes that press while it fades away.
- **With the module `preferences` of the backend off, changing the language always said that it could not be saved**, and the next sign-in brought the old one back. The language is kept in the account now, and the theme in the browser.
- After changing the language in Preferences, the kinds of notices stayed in the old one until the page was opened again.
- The events of the webhooks, the history of credits and the name of the plan in the brand and in the storage come in the language of the page. They came in English.
- A payment that the provider refuses says that nothing was charged and offers another way of paying. It said that there was no answer and that the payment might have gone through.
- The search box of the lists searches only when what is typed changes. In development every list asked the backend twice and went dim for half a second when it opened.
- A generated form that the backend does not accept says "It was not saved. Check the data and try again." instead of a sentence about the server.

## [2.1.0] - 2026-12-22

The first published version. It needs Tenshi Backend 2.1.0.

### What it brings

- **The base.** Sign-in, registration, password recovery, two-factor and social login; profile and security; users, roles and the audit log. Three looks (`neon`, `halo` and `ink`) in dark and light, two mobile navigations, and five languages (English, Spanish, Portuguese, Chinese and Japanese).
- **The SaaS.** Personal, companies or agencies with clients; members and invitations; plans and prices, the subscription, payments, receipts and coupons; credits and packs; the notices of what is about to end; the brand of each company; the metrics of the business.
- **The AI.** Chat with sources, memory and reports; agents with approvals; prompts, tools and usage; scheduled tasks; the chat for the customers of your customer; connecting Claude or Cursor to the app.
- **The operations.** Menu and modules, webhooks, files and imports, background tasks, notifications, email and announcements, logs, cache and flags.
- **Security.** The browser never talks to the backend nor holds a token: sealed `httpOnly` cookies, a strict Content-Security-Policy and every action checked on the server.

### To build your own

- **The plugin of Claude Code** `tenshi-frontend`, with five skills: the screens of a module, one more screen, the contract, the look and the review. `/plugin marketplace add fabian7593/Tenshi-Backend` and `/plugin install tenshi-frontend@tenshi`. ([Generator and skills](docs/en/generator.md))
- **The generator makes one screen per table**, with the list, the detail and the forms. A link to another table is chosen by name; dates open a calendar; decimals, long texts and fixed values have their own field. Everything comes formatted, registered in the menu and in every language.
- **The installer** (`npm run tf -- init`) takes the API key from the backend next to it (`--backend-env`), a sentence for the sign-in (`--tagline`) and the port (`--origin`), and shows your brand: nothing says Tenshi to your customers.
