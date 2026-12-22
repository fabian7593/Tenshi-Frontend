import type { ErrorView } from "@/lib/api-error";
import type { NavArea, NavEntry, WorkSpace } from "@/lib/session";

/** A menu entry as the browser gets it: plain data (the `visible` rule is a function and stays on the server). */
export type ShellEntry = Pick<
  NavEntry,
  "id" | "area" | "labelKey" | "icon" | "href" | "order" | "mobile" | "group"
> & {
  /** The tabs inside this entry's page: the entry stays lit on them, and the command palette lists them too. */
  pageTabs?: readonly ShellTab[];
};

/** A tab inside the page of a menu entry (it is not in the menu itself). */
export type ShellTab = Pick<NavEntry, "id" | "labelKey" | "icon" | "href">;

export interface ShellGroup {
  area: NavArea;
  entries: readonly ShellEntry[];
}

/** What the layout hands to the shell: serializable, already filtered by the session context. */
export interface ShellUser {
  name: string;
  email: string;
  /** The role of the person where they are now (`null` when the backend names none). */
  role?: ShellRole | null;
}

/** The role of the person in the account menu and on the profile: shown, never used to decide anything. */
export interface ShellRole {
  /** Its name in the language of the page, as the backend sends it. */
  name: string;
  /** The kind of role every Tenshi app has (`super_admin`, `admin`, `owner`, `client`), or `null` for another one. */
  key: string | null;
  /** What it lets the person do, when the role has a description; the web writes its own text otherwise. */
  description: string | null;
  /** The company the role is in (multi-tenant); `null` in a single-tenant app. */
  organization: string | null;
  /** The agency an agency person entered the client space through; `null` otherwise. */
  agency: string | null;
}

export interface ShellOrganization {
  id: string;
  name: string;
  /** Code of the role of the person in that company (empty when the backend does not say). */
  role?: string;
  /** The name of that role, in the language of the page: what is shown (`null`: the role no longer exists). */
  roleName?: string | null;
  current: boolean;
  /** The platform suspended the company: it is listed with a mark and cannot be entered. */
  suspended?: boolean;
  /** Why it is suspended, when the backend tells this person (the owner); `null` or missing otherwise. */
  suspendedReason?: string | null;
  /**
   * What the company is to this person (backend 2.1p): an agency, a client space of an agency (`agencyName` says which,
   * only when the backend sends it), or a standard company (no mark: it is the normal case).
   */
  kind?: "standard" | "agency" | "client";
  agencyName?: string | null;
  /** A client space its agency paused: it is listed in grey and cannot be entered. */
  paused?: boolean;
}

/** State of the "new company" form of the switcher: nothing yet, or the codes of what failed. */
export interface ShellCreateState {
  view?: ErrorView;
}

export type ShellTheme = "light" | "dark" | "system";

/** The brand a company wears in the bar: its name, its logo (served by this web) and whether the app brand shows. */
export interface ShellCompanyBrand {
  name: string;
  logo: string | null;
  /** The app brand shown as "powered by"; `null` when the company hides it. */
  poweredBy: string | null;
}

/** The client spaces an agency person may enter, grouped by agency. */
export interface ShellClientGroup {
  agencyName: string;
  /** `current`: the space the person is in now (marked; choosing it again does nothing). */
  items: readonly {
    id: string;
    name: string;
    suspended?: boolean;
    /** Paused by the agency: listed in grey, it cannot be entered. */
    paused?: boolean;
    current?: boolean;
  }[];
}

export interface ShellActions {
  setPreference: (input: { language?: string; theme?: ShellTheme }) => Promise<{ ok: boolean }>;
  signOut: () => Promise<void>;
  signOutEverywhere: () => Promise<void>;
  switchOrganization: (organizationId: string) => Promise<void>;
  /** Creates a company and enters it (the page changes on success). Without it the switcher has no "New company". */
  createCompany?: (previous: ShellCreateState, formData: FormData) => Promise<ShellCreateState>;
  /** Enters a client space of an agency; it answers only when the entry failed (the page changes on success). */
  enterClient?: (clientId: string) => Promise<ShellCreateState>;
}

export interface ShellProps {
  brand: string;
  user: ShellUser;
  tenancy: "single" | "multi";
  /** Name of the organization the session works in (multi-tenant), or null. */
  organizationName: string | null;
  /** Where the person is working: the platform, a company or none; `null` or missing in a SaaS without companies. */
  space?: WorkSpace | null;
  organizations: readonly ShellOrganization[];
  /** The account may start a company now (shows "New company"). */
  canCreateCompany?: boolean;
  /** The account cannot start another one because it owns the most the app allows (shows the limit notice). */
  companyLimitReached?: boolean;
  /** Invitations waiting for the account (0: nothing is shown). */
  pendingInvitations?: number;
  /** Link to the list of every company of the platform (the super admin), or null. */
  allCompaniesHref?: string | null;
  groups: readonly ShellGroup[];
  tabs: readonly ShellEntry[];
  theme: ShellTheme;
  locale: string;
  locales: readonly string[];
  actions: ShellActions;
  /** The sidebar starts collapsed to icons (the choice is kept in a cookie). */
  sidebarCollapsed?: boolean;
  /** The groups of the menu the person folded (`area.group`), kept in a cookie. */
  foldedGroups?: readonly string[];
  /** The brand of the company when it has one that applies: its logo and name replace the app mark. */
  companyBrand?: ShellCompanyBrand | null;
  /** The client spaces the person may enter through their agency (the switcher lists them apart). */
  clientGroups?: readonly ShellClientGroup[];
}
