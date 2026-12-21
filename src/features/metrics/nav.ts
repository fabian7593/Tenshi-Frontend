import type { NavEntry } from "@/lib/session";

/**
 * The business panel of the platform: it needs the module billing (without subscriptions there is nothing to measure) and
 * the permission `subscription.metrics_read`. In an app with companies it is for the platform only: the backend answers 403
 * to whoever acts inside a company, so the entry never shows there (the platform area is not theirs either).
 */
export const metricsNav: NavEntry[] = [
  {
    id: "platform.metrics",
    group: "business",
    area: "platform",
    labelKey: "metrics.nav",
    icon: "chart",
    href: "/platform/metrics",
    module: "billing",
    requires: { anyOf: ["subscription.metrics_read"] },
    order: 58,
    mobile: "more",
  },
];
