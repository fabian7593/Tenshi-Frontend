import { can, hasModule, type NavEntry } from "@/lib/session";

/**
 * The tab "AI" of the company page: what the AI may use (4c), its rules (4d), and the monthly caps, what happens when the
 * credits run out and the level of AI.
 */
export const AI_TAB_ID = "org.ai";

/** The chat of the AI (step 3): for everybody who may use the AI, in their company (or their account without companies). */
export const AI_CHAT_ID = "app.ai-chat";

/** What the AI follows and reads (step 4): the instructions and the sources of the space. */
export const AI_SOURCES_ID = "app.ai-sources";

/** The agents (step 5): the catalog of the agents the person may start, and their runs (a tab of the same page). */
export const AI_AGENTS_ID = "app.ai-agents";
export const AI_RUNS_ID = "app.ai-runs";

/** The tasks in cards (step 5c): a tab of the same page. */
export const AI_TASKS_ID = "app.ai-tasks";

/** The models of the agents and their exams (5b): only for the super admin. */
export const AI_PLATFORM_ID = "platform.ai";

/**
 * A tab under the company (`org.home`), where the module `ai` is on. It needs `ai.knowledge` (what the AI may use, 4c),
 * `ai.rules` (its rules, 4d) or `organization.billing` (the caps, which count credits: only with the module `credits`), the permissions the backend
 * asks; the page and the backend check them again.
 */
export const aiNav: NavEntry[] = [
  {
    id: AI_CHAT_ID,
    area: "app",
    labelKey: "ai.nav.chat",
    icon: "chat",
    href: "/ai/chat",
    module: "ai",
    // Sending a question is creating with the AI; the conversations belong to the company that is entered
    requires: { anyOf: ["ai.create"] },
    visible: (context) => context.tenancy === "single" || context.organization !== null,
    order: 10,
    mobile: "tab",
  },
  {
    id: AI_SOURCES_ID,
    area: "app",
    labelKey: "ai.nav.sources",
    icon: "book",
    href: "/ai/sources",
    module: "ai",
    // Who asks the AI writes their own instructions; who reads the sources sees them (the page shows what applies)
    requires: { anyOf: ["ai.create", "rag.get_all"] },
    visible: (context) => context.tenancy === "single" || context.organization !== null,
    order: 11,
    mobile: "more",
  },
  {
    id: AI_AGENTS_ID,
    area: "app",
    labelKey: "ai.nav.agents",
    icon: "bot",
    href: "/ai/agents",
    module: "ai",
    // Starting an agent is creating with the AI; whether the plan has the agents, the page asks (GET /ai/features)
    requires: { anyOf: ["ai.create"] },
    visible: (context) => context.tenancy === "single" || context.organization !== null,
    order: 12,
    mobile: "more",
  },
  {
    id: AI_TASKS_ID,
    area: "app",
    labelKey: "ai.nav.tasks",
    icon: "clipboard",
    href: "/ai/tasks",
    module: "ai",
    // Using a task is asking the AI; whether the plan has them, the page asks (GET /ai/features)
    requires: { anyOf: ["ai.create"] },
    visible: (context) => context.tenancy === "single" || context.organization !== null,
    order: 12,
    mobile: "more",
    parent: AI_AGENTS_ID,
  },
  {
    id: AI_RUNS_ID,
    area: "app",
    labelKey: "ai.nav.runs",
    icon: "history",
    href: "/ai/runs",
    module: "ai",
    requires: { anyOf: ["ai.get_all"] },
    visible: (context) => context.tenancy === "single" || context.organization !== null,
    order: 13,
    mobile: "more",
    parent: AI_AGENTS_ID,
  },
  {
    id: AI_TAB_ID,
    area: "org",
    labelKey: "ai.nav.title",
    icon: "sparkles",
    href: "/org/ai",
    module: "ai",
    requires: { anyOf: ["ai.knowledge", "ai.rules", "organization.billing"] },
    visible: (context) =>
      context.tenancy === "multi" &&
      context.organization !== null &&
      (can(context, "ai.knowledge") || can(context, "ai.rules") || hasModule(context, "credits")),
    order: 50,
    mobile: "more",
    parent: "org.home",
  },
  {
    id: AI_PLATFORM_ID,
    group: "ai",
    area: "platform",
    labelKey: "ai.nav.exams",
    icon: "bot",
    href: "/platform/ai",
    module: "ai",
    // The backend answers only the super admin (GET /ai/exams)
    visible: (context) => context.role.systemKey === "super_admin",
    order: 88,
    mobile: "more",
  },
];
