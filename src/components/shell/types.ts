import type { NavArea, NavEntry } from "@/lib/session";

/** A menu entry as the browser gets it: plain data (the `visible` rule is a function and stays on the server). */
export type ShellEntry = Pick<
  NavEntry,
  "id" | "area" | "labelKey" | "icon" | "href" | "order" | "mobile"
>;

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
  current: boolean;
}

export type ShellTheme = "light" | "dark" | "system";

export interface ShellActions {
  setPreference: (input: { language?: string; theme?: ShellTheme }) => Promise<{ ok: boolean }>;
  signOut: () => Promise<void>;
  signOutEverywhere: () => Promise<void>;
  switchOrganization: (organizationId: string) => Promise<void>;
}

export interface ShellProps {
  brand: string;
  user: ShellUser;
  tenancy: "single" | "multi";
  /** Name of the organization the session works in (multi-tenant), or null. */
  organizationName: string | null;
  organizations: readonly ShellOrganization[];
  groups: readonly ShellGroup[];
  tabs: readonly ShellEntry[];
  theme: ShellTheme;
  locale: string;
  locales: readonly string[];
  actions: ShellActions;
  /** The sidebar starts collapsed to icons (the choice is kept in a cookie). */
  sidebarCollapsed?: boolean;
}
