import type { NavEntry } from "@/lib/session";

/**
 * The tabs of the agency in the company page: "Clients" and "Team access". They exist only where the app turns client
 * spaces on; `navFor` drops them when the shell layout says they do not apply (`clientsTabsShow`: a client space has no
 * agency routes). The client's people never get them.
 */
export const agencyNav: NavEntry[] = [
  {
    id: "org.clients",
    area: "org",
    labelKey: "agency.nav.clients",
    icon: "briefcase",
    href: "/org/clients",
    requires: { anyOf: ["organization.client_read"] },
    visible: (context) => context.tenancy === "multi" && context.organization?.kind !== "client",
    order: 15,
    mobile: "more",
    parent: "org.home",
  },
  {
    id: "org.team_access",
    area: "org",
    labelKey: "agency.nav.teamAccess",
    icon: "shield",
    href: "/org/team-access",
    requires: { anyOf: ["organization.client_read"] },
    // There is nobody to let in until there is a client: the first one makes the company an agency
    visible: (context) => context.tenancy === "multi" && context.organization?.kind === "agency",
    order: 16,
    mobile: "more",
    parent: "org.home",
  },
];
