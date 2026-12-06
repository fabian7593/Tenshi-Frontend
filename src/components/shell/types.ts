import type { ErrorView } from "@/lib/api-error";
import type { NavArea, NavEntry } from "@/lib/session";

/** A menu entry as the browser gets it: plain data (the `visible` rule is a function and stays on the server). */
export type ShellEntry = Pick<
  NavEntry,
  "id" | "area" | "labelKey" | "icon" | "href" | "order" | "mobile"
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
}

export interface ShellOrganization {
  id: string;
  name: string;
  /** Code of the role of the person in that company (empty when the backend does not say). */
  role?: string;
  current: boolean;
  /** The platform suspended the company: it is listed with a mark and cannot be entered. */
  suspended?: boolean;
  /** Why it is suspended, when the backend tells this person (the owner); `null` or missing otherwise. */
  suspendedReason?: string | null;
}

/** State of the "new company" form of the switcher: nothing yet, or the codes of what failed. */
export interface ShellCreateState {
  view?: ErrorView;
}

export type ShellTheme = "light" | "dark" | "system";

export interface ShellActions {
  setPreference: (input: { language?: string; theme?: ShellTheme }) => Promise<{ ok: boolean }>;
  signOut: () => Promise<void>;
  signOutEverywhere: () => Promise<void>;
  switchOrganization: (organizationId: string) => Promise<void>;
  /** Creates a company and enters it (the page changes on success). Without it the switcher has no "New company". */
  createCompany?: (previous: ShellCreateState, formData: FormData) => Promise<ShellCreateState>;
}

export interface ShellProps {
  brand: string;
  user: ShellUser;
  tenancy: "single" | "multi";
  /** Name of the organization the session works in (multi-tenant), or null. */
  organizationName: string | null;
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
}
