import type { NavEntry, SessionContext } from "@/lib/session";
import { frontendConfig } from "../../../tenshi-web.config";

/**
 * Who works the subscriptions of everyone, as the backend decides it (`mayManagePlatform`): in multi mode the super
 * admin, or a platform role acting outside every company. The owner of a company holds `subscription.*` too (to buy and
 * change its own plan, inside "Subscription"), and inside a company those routes answer 403: the entry is not theirs.
 */
export const actsForPlatform = (context: SessionContext): boolean =>
  context.tenancy === "single" ||
  context.role.systemKey === "super_admin" ||
  context.organization === null;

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
    group: "business",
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
    group: "business",
    area: "platform",
    labelKey: "billing.nav.subscriptions",
    icon: "receipt",
    href: "/platform/subscriptions",
    module: "billing",
    requires: { anyOf: ["subscription.get_all", "subscription.update"] },
    visible: actsForPlatform,
    order: 65,
    mobile: "more",
  },
  {
    id: "platform.payments",
    group: "business",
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
    group: "business",
    area: "platform",
    labelKey: "billing.nav.coupons",
    icon: "ticket",
    href: "/platform/coupons",
    module: "billing",
    requires: { anyOf: ["coupon.get_all", "coupon.update"] },
    // Coupons are a switch of the template: off, the entry does not exist (the page answers 404 as well)
    visible: () => frontendConfig.PAYMENTS.COUPONS,
    order: 75,
    mobile: "more",
  },
];
