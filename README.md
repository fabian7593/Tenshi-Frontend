# Tenshi Frontend

**English** · [Español](README.es.md)

**Website:** every guide of the front end and the backend, and the course, in English and Spanish, with search: [fabian7593.github.io/Tenshi-Website](https://fabian7593.github.io/Tenshi-Website/)

The front end of [Tenshi](https://github.com/fabian7593/Tenshi-Backend), the Node.js backend framework. It is a
parallel project of Tenshi Backend and it **adapts to it**: it asks the backend what it offers (`GET /app/capabilities`,
`GET /me/context`) and shows only that. Next.js talks to the backend only from its own server (backend-for-frontend),
with sealed `httpOnly` session cookies, a strict Content-Security-Policy and no secret in the browser.

> **Status: 2.4.2.** It goes with Tenshi Backend 2.4.2. Phases 1 to 4 are done: the base (account, users, roles, templates and the generator), SaaS (companies, plans, payments and credits), AI (chat, agents, documents and prompts) and the platform operations (webhooks, jobs, files, notifications, flags, logs and email). The specifications in [`specs/`](specs/README.md) are the source of truth.

## Quick start with Claude Code

You have nothing yet? The plugin of Tenshi downloads the backend and this web, installs them and leaves both running:

```
/plugin marketplace add fabian7593/Tenshi-Backend
/plugin install tenshi@tenshi
/plugin install tenshi-frontend@tenshi
```

Then say what you want to sell: "I want a SaaS for hair salons". The first plugin creates the project; the second one builds
the screens of your own tables. By hand, or with another tool:

## Quick start (4 steps)

You need Node.js 22.13 or newer and a running Tenshi backend (2.2 or newer).

The web is another project. Put it **next to** the folder of your backend:

```bash
git clone https://github.com/fabian7593/Tenshi-Frontend.git web     # 1. download it, next to `backend`
cd web
npm ci                                                              # 2. install
npx tsx scripts/tf.ts init --backend-env=../backend/.env            # 3. answer the questions; it takes the API key from that file
npm run dev                                                         # 4. open http://localhost:3001/sign-in
```

`init` asks for the name, the backend address, the template, the mobile navigation and which features to hide. It
reads what your backend offers, writes `tenshi-frontend-config.json` and `.env.local` (it generates the session key and
takes the API key without showing it) and ends by checking the result. On PowerShell, quote the double dash:
`npm run tf '--' init`.

Try another look without touching your files: `npm run tf -- preview --template=halo --mobile-navigation=drawer`.

## Documentation

The same guides are on the [website](https://fabian7593.github.io/Tenshi-Website/), with search.

| English                                                                               | Español                                                                                           |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| [Getting started](docs/en/getting-started.md)                                         | [Primeros pasos](docs/es/getting-started.md)                                                      |
| [Configuration (every key)](docs/en/configuration.md)                                 | [Configuración (todas las claves)](docs/es/configuration.md)                                      |
| [Templates and gallery](docs/en/templates.md)                                         | [Plantillas y galería](docs/es/templates.md)                                                      |
| [Architecture](docs/en/architecture.md)                                               | [Arquitectura](docs/es/architecture.md)                                                           |
| [Security](docs/en/security.md)                                                       | [Seguridad](docs/es/security.md)                                                                  |
| [SaaS shapes, companies and roles](docs/en/saas-and-roles.md)                         | [Tipos de SaaS, empresas y roles](docs/es/saas-and-roles.md)                                      |
| [Plans and prices](docs/en/plans-and-prices.md)                                       | [Planes y precios](docs/es/plans-and-prices.md)                                                   |
| [The subscription](docs/en/subscriptions.md)                                          | [La suscripción](docs/es/subscriptions.md)                                                        |
| [Paying: checkout, return and terms](docs/en/checkout.md)                             | [Pagar: checkout, regreso y términos](docs/es/checkout.md)                                        |
| [Payments and coupons of the platform](docs/en/platform-payments.md)                  | [Pagos y cupones de la plataforma](docs/es/platform-payments.md)                                  |
| [Testing payments in the sandbox](docs/en/payments-sandbox.md)                        | [Probar pagos en el sandbox](docs/es/payments-sandbox.md)                                         |
| [Credits: wallet, packs, action prices, adjust and the 402 sheet](docs/en/credits.md) | [Créditos: billetera, paquetes, precios por acción, ajuste y la hoja del 402](docs/es/credits.md) |
| [AI: levels, plans and monthly caps](docs/en/ai.md)                                   | [IA: niveles, planes y topes del mes](docs/es/ai.md)                                              |
| [Notices: banner and usage bars](docs/en/notices.md)                                  | [Avisos: banner y barras de uso](docs/es/notices.md)                                              |
| [Notifications: the bell and a version per language](docs/en/notifications.md)        | [Notificaciones: la campana y una versión por idioma](docs/es/notifications.md)                   |
| [Reports and dashboards](docs/en/reports.md)                                          | [Reportes y tableros](docs/es/reports.md)                                                         |
| [The use and the cost of the AI](docs/en/ai-usage.md)                                 | [El uso y el costo de la IA](docs/es/ai-usage.md)                                                 |
| [The prompts of the AI and the search by meaning](docs/en/ai-prompts.md)              | [Los prompts de la IA y la búsqueda por significado](docs/es/ai-prompts.md)                       |
| [Ask and search with the AI in Ctrl+K](docs/en/ai-search.md)                          | [Preguntar y buscar con la IA en Ctrl+K](docs/es/ai-search.md)                                    |
| [Complete with AI, in a form](docs/en/ai-complete.md)                                 | [Completar con IA, en un formulario](docs/es/ai-complete.md)                                      |
| [Scheduled: tasks and dashboards by themselves](docs/en/schedules.md)                 | [Programados: tareas y tableros que corren solos](docs/es/schedules.md)                           |
| [The business panel (metrics)](docs/en/business-metrics.md)                           | [El panel de negocio (métricas)](docs/es/business-metrics.md)                                     |
| [Map of all the screens](docs/en/screens.md)                                          | [Mapa de todas las pantallas](docs/es/screens.md)                                                 |
| [The menu, its groups and the modules](docs/en/menu-and-modules.md)                   | [El menú, sus grupos y los módulos](docs/es/menu-and-modules.md)                                  |
| [Connect your AI (Claude, Cursor) to the app](docs/en/connect-your-ai.md)             | [Conecta tu IA (Claude, Cursor) a la app](docs/es/connect-your-ai.md)                             |
| [The AI tools of the platform](docs/en/ai-tools.md)                                   | [Las herramientas de IA de la plataforma](docs/es/ai-tools.md)                                    |
| [What the AI remembers](docs/en/ai-memory.md)                                         | [Lo que la IA recuerda](docs/es/ai-memory.md)                                                     |
| [The chat for the customer of your customer](docs/en/customer-chat.md)                | [El chat para el cliente de tu cliente](docs/es/customer-chat.md)                                 |
| [Webhooks: connect your SaaS to anything](docs/en/webhooks.md)                        | [Webhooks: conecta tu SaaS con cualquier cosa](docs/es/webhooks.md)                               |
| [The landing page: your public page](docs/en/landing.md)                              | [La landing: tu página pública](docs/es/landing.md)                                               |
| [Files and imports](docs/en/files-and-imports.md)                                     | [Archivos e importaciones](docs/es/files-and-imports.md)                                          |
| [The lists of options](docs/en/lists.md)                                              | [Las listas de opciones](docs/es/lists.md)                                                        |
| [Background tasks: «My tasks» and the platform](docs/en/background-tasks.md)          | [Tareas en segundo plano: «Mis tareas» y la plataforma](docs/es/background-tasks.md)              |
| [Email and announcements](docs/en/email-and-announcements.md)                         | [Correo y anuncios](docs/es/email-and-announcements.md)                                           |
| [Logs, cache and feature flags](docs/en/logs-cache-and-flags.md)                      | [Registros, caché e interruptores de funciones](docs/es/logs-cache-and-flags.md)                  |
| [Deployment](docs/en/deployment.md)                                                   | [Despliegue](docs/es/deployment.md)                                                               |
| [Testing](docs/en/testing.md)                                                         | [Pruebas](docs/es/testing.md)                                                                     |
| [Generator and skills](docs/en/generator.md)                                          | [Generador y skills](docs/es/generator.md)                                                        |
| [Languages](docs/en/languages.md)                                                     | [Idiomas](docs/es/languages.md)                                                                   |
| [Translation glossary](docs/en/i18n-glossary.md)                                      | [Glosario de traducción](docs/es/i18n-glossary.md)                                                |

## Commands

| Command                                        | What it does                                                               |
| ---------------------------------------------- | -------------------------------------------------------------------------- |
| `npm run dev` / `build` / `start`              | Develop (port of `PORT`, 3001 by default), build, run the standalone build |
| `npm run tf -- init`                           | The installer: questions, `tenshi-frontend-config.json`, `.env.local`      |
| `npm run tf -- config check [--backend]`       | Validates the configuration (and compares it with what the backend offers) |
| `npm run tf -- preview --template=…`           | Starts the app with a template and navigation, the config file untouched   |
| `npm run tf -- docs screenshots`               | Takes the gallery of templates                                             |
| `npm run tf -- doctor`                         | Checks the environment (names only, never values)                          |
| `npm run tf -- contract sync --from=<backend>` | Copies `openapi.json` and generates the types                              |
| `npm run tf -- map` / `roles`                  | The map of the web; the roles of the development backend                   |
| `npx tsx scripts/tf.ts generate feature <m>`   | The screens of a backend module, from the contract (asks first)            |
| `npm run tf -- check`                          | Everything the CI runs                                                     |
| `npm run e2e`                                  | Builds and runs Playwright against a mock backend                          |

`npm run tw` still works for now as a temporary alias of `npm run tf`.

## The Tenshi repositories

| Repository                                                       | What it is                                                                                                                                        |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Tenshi-Backend](https://github.com/fabian7593/Tenshi-Backend)   | The API: Express, TypeORM and MariaDB, MySQL, PostgreSQL or SQL Server, the modules, the generator and the skills                                 |
| [Tenshi-Frontend](https://github.com/fabian7593/Tenshi-Frontend) | This repository: the app, every screen, in five languages                                                                                         |
| [Tenshi-Website](https://github.com/fabian7593/Tenshi-Website)   | The website: the docs of both repositories and the course, at [fabian7593.github.io/Tenshi-Website](https://fabian7593.github.io/Tenshi-Website/) |

## Security

See [`specs/020-security.md`](specs/020-security.md) and [docs/en/security.md](docs/en/security.md). To report a
vulnerability, contact the maintainers privately (see the security policy of the Tenshi backend); do not open a public
issue.

## Contributing

Spec first, then code. Sign off every commit (`git commit -s`, DCO). License: Apache-2.0
([`LICENSE`](LICENSE), [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)).
