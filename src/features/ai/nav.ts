import { hasModule, type NavEntry } from "@/lib/session";

/** The tab "AI" of the company page: the monthly caps, what happens when the credits run out and the level of AI. */
export const AI_TAB_ID = "org.ai";

/**
 * A tab under the company (`org.home`), only where the modules `ai` and `credits` are on (the caps count credits). It
 * needs `organization.billing`, the same
 * permission the backend asks to set the caps; the page and the backend check it again.
 */
export const aiNav: NavEntry[] = [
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
