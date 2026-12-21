import type { NavEntry } from "@/lib/session";

/** One section of the account: a tab of its page, which the search (Ctrl+K) finds by its name. */
const section = (
  name: string,
  icon: string,
  order: number,
  more: Partial<NavEntry> = {},
): NavEntry => ({
  id: `account.${name}`,
  area: "account",
  labelKey: `account.tabs.${name}`,
  icon,
  href: `/account/${name}`,
  order,
  mobile: "more",
  parent: "account.home",
  ...more,
});

/** The account: one entry in the menu, and its sections, which the frame of the account draws as tabs. */
export const accountNav: NavEntry[] = [
  {
    id: "account.home",
    area: "account",
    labelKey: "account.nav.account",
    icon: "user",
    href: "/account",
    order: 0,
    mobile: "tab",
  },
  section("security", "shield", 1),
  section("sessions", "history", 2),
  section("connected", "cable", 3, { module: "oauth" }),
  section("companies", "building", 4, { visible: (context) => context.tenancy === "multi" }),
  section("notifications", "bell", 90),
  section("preferences", "settings", 91),
  section("privacy", "scroll", 92),
];

/** The entries of the app without the sections of the account that this app does not have (its `FEATURES`). */
export const accountNavFor = (
  entries: readonly NavEntry[],
  has: { sessions: boolean; connected: boolean; privacy: boolean },
): NavEntry[] => {
  const off = new Set(
    Object.entries(has)
      .filter(([, on]) => !on)
      .map(([name]) => `account.${name}`),
  );
  return entries.filter((entry) => !off.has(entry.id));
};
