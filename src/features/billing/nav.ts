import type { NavEntry } from "@/lib/session";
import { frontendConfig } from "../../../tenshi-web.config";

/**
 * The billing entries of the menu. They exist only where the module billing is on (the price page is public and has no
 * entry). "Subscription" is for everybody in the company: the tabs Plan and Usage sit inside its page, and what a person
 * may change inside it follows `organization.billing` (the owner, in a single-company app). The plans and the
 * subscriptions of everyone are for the platform and need their own permissions; every action asks again, and the
 * backend decides in the end.
 */
export const billingNav: NavEntry[] = [
  {
    id: "app.subscription",
    area: "app",
    labelKey: "billing.nav.subscription",
    icon: "card",
    href: "/billing",
    module: "billing",
    // With companies the subscription is the company's: it needs one to be entered
    visible: (context) => context.tenancy === "single" || context.organization !== null,
    order: 80,
    mobile: "more",
  },
  {
    id: "platform.plans",
    area: "platform",
    labelKey: "billing.nav.plans",
    icon: "tag",
    href: "/platform/plans",
    module: "billing",
    requires: { anyOf: ["plan.get_all", "plan.update"] },
    order: 60,
    mobile: "more",
  },
  {
    id: "platform.subscriptions",
    area: "platform",
    labelKey: "billing.nav.subscriptions",
    icon: "receipt",
    href: "/platform/subscriptions",
    module: "billing",
    requires: { anyOf: ["subscription.get_all", "subscription.update"] },
    order: 65,
    mobile: "more",
  },
  {
    id: "platform.payments",
    area: "platform",
    labelKey: "billing.nav.payments",
    icon: "card",
    href: "/platform/payments",
    module: "billing",
    requires: { anyOf: ["payment.get_all", "payment.update"] },
    order: 70,
    mobile: "more",
  },
  {
    id: "platform.coupons",
    area: "platform",
    labelKey: "billing.nav.coupons",
    icon: "tag",
    href: "/platform/coupons",
    module: "billing",
    requires: { anyOf: ["coupon.get_all", "coupon.update"] },
    // Coupons are a switch of the template: off, the entry does not exist (the page answers 404 as well)
    visible: () => frontendConfig.PAYMENTS.COUPONS,
    order: 75,
    mobile: "more",
  },
];
