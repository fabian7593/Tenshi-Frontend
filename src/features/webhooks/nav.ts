import type { NavEntry } from "@/lib/session";

export const ORG_WEBHOOKS_HREF = "/org/webhooks";
export const PLATFORM_WEBHOOKS_HREF = "/platform/webhooks";
export const ACCOUNT_WEBHOOKS_HREF = "/account/webhooks";
export const WEBHOOK_MANAGE = "webhook.manage";

/**
 * Webhooks (spec 130, d8 to d12), in the three places a destination can belong to: a tab of the company (its owner and
 * admins), Integrations of the platform (the super admin, every company), and a tab of the account without companies.
 */
export const webhooksNav: NavEntry[] = [
  {
    id: "org.webhooks",
    area: "org",
    // With "Connect your AI", in the Integrations of the company (spec 130, d3)
    group: "integrations",
    labelKey: "webhooks.nav",
    icon: "webhook",
    href: ORG_WEBHOOKS_HREF,
    module: "webhooks",
    requires: { anyOf: [WEBHOOK_MANAGE] },
    visible: (context) => context.tenancy === "multi" && context.organization !== null,
    order: 55,
    mobile: "more",
    parent: "org.home",
  },
  {
    id: "platform.webhooks",
    area: "platform",
    group: "integrations",
    labelKey: "webhooks.nav",
    icon: "webhook",
    href: PLATFORM_WEBHOOKS_HREF,
    module: "webhooks",
    // Only the super admin has the destinations of the platform (the backend checks it again)
    visible: (context) => context.role.systemKey === "super_admin",
    order: 60,
    mobile: "more",
  },
  {
    id: "account.webhooks",
    area: "account",
    labelKey: "webhooks.nav",
    icon: "webhook",
    href: ACCOUNT_WEBHOOKS_HREF,
    module: "webhooks",
    requires: { anyOf: [WEBHOOK_MANAGE] },
    visible: (context) => context.tenancy === "single" && context.role.systemKey !== "super_admin",
    order: 40,
    mobile: "more",
    parent: "account.home",
  },
];
