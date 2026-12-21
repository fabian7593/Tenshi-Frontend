import type { NavEntry } from "@/lib/session";

/** Users of the platform (`/User/*`). Shown to whoever may list users, when the `users` module is on. */
export const usersNav: NavEntry[] = [
  {
    id: "platform.users",
    group: "people",
    area: "platform",
    labelKey: "users.nav.title",
    icon: "users",
    href: "/platform/users",
    module: "users",
    requires: { anyOf: ["user.get_all"] },
    order: 10,
    mobile: "more",
  },
];
