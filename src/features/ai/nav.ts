import { hasModule, type NavEntry } from "@/lib/session";

/** The tab "AI" of the company page: the monthly caps, what happens when the credits run out and the level of AI. */
export const AI_TAB_ID = "org.ai";

/** The chat of the AI (step 3): for everybody who may use the AI, in their company (or their account without companies). */
export const AI_CHAT_ID = "app.ai-chat";

/** What the AI follows and reads (step 4): the instructions and the sources of the space. */
export const AI_SOURCES_ID = "app.ai-sources";

/**
 * A tab under the company (`org.home`), only where the modules `ai` and `credits` are on (the caps count credits). It
 * needs `organization.billing`, the same
 * permission the backend asks to set the caps; the page and the backend check it again.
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
    id: AI_TAB_ID,
    area: "org",
    labelKey: "ai.nav.title",
    icon: "sparkles",
    href: "/org/ai",
    module: "ai",
    requires: { anyOf: ["organization.billing"] },
    visible: (context) =>
      context.tenancy === "multi" && context.organization !== null && hasModule(context, "credits"),
    order: 50,
    mobile: "more",
    parent: "org.home",
  },
];
