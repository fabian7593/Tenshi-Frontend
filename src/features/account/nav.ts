import type { NavEntry } from "@/lib/session";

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
];
