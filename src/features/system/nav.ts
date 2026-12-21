import type { NavEntry } from "@/lib/session";

/** The menu entries of this feature (spec 130, phase 4, step 7): logs, cache and feature flags of the platform. */
export const systemNav: NavEntry[] = [
  {
    id: "platform.logs",
    group: "operations",
    area: "platform",
    labelKey: "system.logs.nav.title",
    icon: "activity",
    href: "/platform/logs",
    module: "logs",
    requires: { anyOf: ["log.get_all"] },
    order: 32,
    mobile: "more",
  },
  {
    id: "platform.cache",
    group: "operations",
    area: "platform",
    labelKey: "system.cache.nav.title",
    icon: "database",
    href: "/platform/cache",
    module: "cache",
    requires: { anyOf: ["cache.read"] },
    order: 34,
    mobile: "more",
  },
  {
    id: "platform.flags",
    group: "operations",
    area: "platform",
    labelKey: "system.flags.nav.title",
    icon: "flag",
    href: "/platform/flags",
    module: "preferences",
    requires: { anyOf: ["module.read"] },
    order: 36,
    mobile: "more",
  },
];
