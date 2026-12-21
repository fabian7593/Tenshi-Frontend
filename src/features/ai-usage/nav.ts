import { can, hasModule, type NavEntry, type SessionContext } from "@/lib/session";

export const ORG_USAGE_HREF = "/org/ai/usage";
export const MY_USAGE_HREF = "/account/ai";
export const PLATFORM_USAGE_HREF = "/platform/ai/usage";

/** Who has a use of their own to see: whoever may ask the AI something. */
export const canSeeMyUsage = (context: SessionContext): boolean =>
  hasModule(context, "ai") && can(context, "ai.create");

/** The pages of the use of the AI (step 7): a part of the page of the AI of the company, and one of the platform. */
export const aiUsageNav: NavEntry[] = [
  {
    id: "org.ai-usage",
    area: "org",
    labelKey: "aiUsage.nav.company",
    icon: "chart",
    href: ORG_USAGE_HREF,
    module: "ai",
    requires: { anyOf: ["ai.usage_organization"] },
    visible: (context) => context.tenancy === "multi" && context.organization !== null,
    order: 51,
    mobile: "more",
    parent: "org.home",
  },
  {
    id: "account.ai-usage",
    area: "account",
    labelKey: "account.tabs.ai",
    icon: "chart",
    href: MY_USAGE_HREF,
    module: "ai",
    visible: canSeeMyUsage,
    order: 5,
    mobile: "more",
    parent: "account.home",
  },
  {
    id: "platform.ai-usage",
    area: "platform",
    labelKey: "aiUsage.nav.platform",
    icon: "chart",
    href: PLATFORM_USAGE_HREF,
    module: "ai",
    // The backend gives the use of every company, with its cost, only to the super admin
    visible: (context) => context.role.systemKey === "super_admin",
    order: 89,
    mobile: "more",
    parent: "platform.ai",
  },
];
