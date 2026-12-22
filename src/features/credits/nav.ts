import type { NavEntry } from "@/lib/session";

/**
 * The credits entries of the menu. They exist only where the module `credits` is on. The wallet is for everybody in the
 * company (the account in a single-company app); what a person may buy follows `organization.billing`. The packs and the
 * rates are for the platform and need their own permissions; every action asks again, and the backend decides.
 */
export const creditsNav: NavEntry[] = [
  {
    id: "app.credits",
    area: "app",
    labelKey: "credits.nav.wallet",
    icon: "coins",
    href: "/credits",
    module: "credits",
    // With companies the wallet is the company's: it needs one to be entered
    visible: (context) => context.tenancy === "single" || context.organization !== null,
    order: 82,
    mobile: "more",
  },
  {
    id: "platform.credit-packs",
    group: "business",
    area: "platform",
    labelKey: "credits.nav.packs",
    icon: "coins",
    href: "/platform/credit-packs",
    module: "credits",
    requires: { anyOf: ["credit_pack.get_all", "credit_pack.update"] },
    order: 85,
    mobile: "more",
  },
  {
    id: "platform.credit-rates",
    group: "business",
    area: "platform",
    labelKey: "credits.nav.rates",
    icon: "cpu",
    href: "/platform/credit-rates",
    module: "credits",
    requires: { anyOf: ["ai_credit_rate.get_all", "ai_credit_rate.update"] },
    order: 87,
    mobile: "more",
  },
  {
    id: "platform.credit-prices",
    group: "business",
    area: "platform",
    labelKey: "credits.nav.prices",
    icon: "price",
    href: "/platform/credit-prices",
    module: "credits",
    requires: { anyOf: ["credit_action_price.get_all", "credit_action_price.update"] },
    // Beside the packs: what the customer buys, and what each action spends
    order: 86,
    mobile: "more",
  },
];
