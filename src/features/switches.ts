/**
 * The inventory of the switches of the web (spec 130, 4.1, d2): every module of the backend, and the screens it brings.
 * The full table, with the other switches (feature flags, AI features, plans, companies, people), is the guide "Who
 * decides what" of the backend docs. `switches.test.ts` checks that the menu and this list agree, so a new module or a
 * new screen without its row fails.
 */

/** A module and the menu entries it turns on; `none` says why a module has no screen of its own. */
export type ModuleScreens = { screens: readonly string[] } | { none: string };

export const MODULE_SCREENS: Readonly<Record<string, ModuleScreens>> = {
  // Always on (core): their screens show whatever MODULES says
  auth: { none: "Sign-in, sign-up and the account pages: core, always on" },
  config: { none: "Core; its list of modules is platform.modules (core screens)" },
  users: { screens: ["platform.users"] },
  roles: { screens: ["platform.roles"] },
  audit: { screens: ["platform.audit"] },
  health: { none: "Answers the hosting service only" },
  privacy: { none: "Consents and data export live in the account pages" },
  logs: { screens: ["platform.logs"] },
  // Switchable
  ai: {
    screens: [
      "app.ai-chat",
      "app.ai-sources",
      "app.ai-agents",
      "app.ai-tasks",
      "app.ai-runs",
      "account.ai-memory",
      "account.ai-usage",
      "org.ai",
      "org.ai-usage",
      "platform.ai",
      "platform.ai-usage",
    ],
  },
  billing: {
    screens: [
      "app.subscription",
      "platform.plans",
      "platform.subscriptions",
      "platform.payments",
      "platform.coupons",
      "platform.metrics",
    ],
  },
  cache: { screens: ["platform.cache"] },
  credits: {
    screens: [
      "app.credits",
      "platform.credit-packs",
      "platform.credit-rates",
      "platform.credit-prices",
    ],
  },
  customer_chat: { screens: ["org.customer-chat", "app.customer-chat"] },
  document: { none: "Receipts and other PDFs open from the pages that make them" },
  email: { screens: ["platform.email"] },
  embeddings: { screens: ["platform.ai-search"] },
  // And the forms of the landing (`LANDING` of the configuration)
  leads: { screens: ["platform.leads"] },
  mcp: { screens: ["account.connect-ai", "org.connect-ai", "platform.mcp"] },
  notification: { screens: ["platform.notification"] },
  // And the buttons of the sign-in page
  oauth: { screens: ["account.connected"] },
  openapi: { none: "The documentation of the API, for developers" },
  organizations: { screens: ["platform.organizations"] },
  payments: { none: "Checkout and payment methods live in the billing pages" },
  preferences: { screens: ["platform.flags"] },
  prompts: { screens: ["platform.ai-prompts"] },
  queue: { screens: ["app.tasks", "platform.jobs"] },
  rag: { none: "The sources of the AI belong to the module ai (app.ai-sources)" },
  reports: { screens: ["app.reports"] },
  schedules: { screens: ["app.schedules"] },
  semantic: { none: "Works inside the AI, nothing to show" },
  udc: { screens: ["platform.lists"] },
  uploads: { screens: ["platform.files"] },
  vector: { none: "Storage of the search by meaning, nothing to show" },
  webhooks: { screens: ["org.webhooks", "platform.webhooks", "account.webhooks"] },
};

/**
 * Menu entries without a module of their own: always there (the home of each area, the account, the modules list), or
 * pages of a company, whose whole area exists only with the module `organizations`.
 */
export const CORE_SCREENS: readonly string[] = [
  "app.home",
  "org.home",
  "platform.home",
  "account.home",
  "account.security",
  "account.sessions",
  "account.companies",
  "account.notifications",
  "account.preferences",
  "account.privacy",
  "platform.modules",
  "org.members",
  "org.invitations",
  "org.roles",
  "org.settings",
  "org.brand",
  "org.clients",
  "org.team_access",
];
