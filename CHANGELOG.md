# Changelog

All notable changes to Tenshi Frontend are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/). A version of this web goes with the same version of [Tenshi Backend](https://github.com/fabian7593/Tenshi-Backend).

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
