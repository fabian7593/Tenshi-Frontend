import { canAny, hasModule, hasUi, type SessionContext } from "./context";

export const NAV_AREAS = ["app", "org", "platform", "account"] as const;
export type NavArea = (typeof NAV_AREAS)[number];

/**
 * The groups inside an area (spec 130, d3), in the order the menu shows them. A group folds, and the person's choice is
 * kept; a group with one visible entry shows that entry alone, and an empty group does not show.
 */
export const NAV_SUBGROUPS = ["people", "business", "ai", "operations", "integrations"] as const;
export type NavSubgroup = (typeof NAV_SUBGROUPS)[number];

export interface NavRequirement {
  /** The user needs at least one of these permissions. */
  anyOf?: readonly string[];
  /** The user needs at least one of these `ui.*` keys. */
  ui?: readonly string[];
}

export interface NavEntry {
  id: string;
  area: NavArea;
  labelKey: string;
  icon: string;
  href: string;
  /** The group of the area it belongs to (the platform menu uses them); without one it shows before the groups. */
  group?: NavSubgroup;
  /** Backend module of the entry; hidden when the module is off. */
  module?: string;
  requires?: NavRequirement;
  /** Extra rule that the permissions cannot say (for example "multi-tenant owners and admins"). */
  visible?: (context: SessionContext) => boolean;
  order: number;
  /** On a phone: "tab" (bottom bar, at most four) or "more". */
  mobile: "tab" | "more";
  /**
   * Id of the entry whose page shows this one as a tab (for example the members tab inside the company page). The menu
   * shows only that entry, lit on all its tabs; this entry still decides who may open its own page.
   */
  parent?: string;
  /**
   * With `parent`: when the person may not open that entry, this one takes its place in the menu (the first one that may
   * be opened; it shows the others as tabs). Without it the page would open only by its address.
   */
  alone?: boolean;
}

export interface NavGroup {
  area: NavArea;
  entries: NavEntry[];
}

export const MAX_MOBILE_TABS = 4;

/** True when the entry is visible for this context: its module is on and a permission or ui key is held. */
export function isEntryVisible(entry: NavEntry, context: SessionContext): boolean {
  if (entry.module !== undefined && !hasModule(context, entry.module)) return false;
  if (entry.visible !== undefined && !entry.visible(context)) return false;
  const anyOf = entry.requires?.anyOf;
  const ui = entry.requires?.ui;
  if (anyOf === undefined && ui === undefined) return true;
  const byPermission = anyOf !== undefined && anyOf.length > 0 && canAny(context, anyOf);
  const byUi = ui !== undefined && ui.some((key) => hasUi(context, key));
  return byPermission || byUi;
}

const byOrder = (a: NavEntry, b: NavEntry): number => a.order - b.order || a.id.localeCompare(b.id);

/**
 * The menu: the visible entries, grouped by area (in the order of NAV_AREAS) and sorted. Empty areas are dropped, and
 * so are the tabs (`parent`): their page is reached through the parent entry, or by themselves when the person may not
 * open it (`alone`).
 */
export function filterNav(entries: readonly NavEntry[], context: SessionContext): NavGroup[] {
  const allowed = entries.filter((entry) => isEntryVisible(entry, context)).sort(byOrder);
  const visible = allowed.filter((entry) => {
    if (entry.parent === undefined) return true;
    if (entry.alone !== true || allowed.some((other) => other.id === entry.parent)) return false;
    return allowed.find((other) => other.alone === true && other.parent === entry.parent) === entry;
  });
  return NAV_AREAS.map((area) => ({
    area,
    entries: visible.filter((entry) => entry.area === area).sort(byOrder),
  })).filter((group) => group.entries.length > 0);
}

/** Splits visible entries for a phone: up to four tabs, the rest (and the "more" ones) go under "More". */
export function splitMobile(groups: readonly NavGroup[]): { tabs: NavEntry[]; more: NavEntry[] } {
  const all = groups.flatMap((group) => group.entries);
  const candidates = all.filter((entry) => entry.mobile === "tab");
  const tabs = candidates.slice(0, MAX_MOBILE_TABS);
  const tabIds = new Set(tabs.map((entry) => entry.id));
  return { tabs, more: all.filter((entry) => !tabIds.has(entry.id)) };
}

/** The tabs inside the page of `entry` (the entries whose `parent` is it) that this user may open, sorted. */
export function tabsOf(
  entries: readonly NavEntry[],
  entry: Pick<NavEntry, "id">,
  context: SessionContext,
): NavEntry[] {
  return entries
    .filter((other) => other.parent === entry.id && isEntryVisible(other, context))
    .sort(byOrder);
}

/** The entry a page belongs to: the one with the longest `href` that `href` is or starts with. */
function entryAt(entries: readonly NavEntry[], href: string): NavEntry | undefined {
  const matches = entries.filter(
    (entry) => href === entry.href || href.startsWith(`${entry.href}/`),
  );
  return matches.sort((a, b) => b.href.length - a.href.length)[0];
}

/** The same filter for a page: may this user open `href`? Used for "no access" on a hidden route. */
export function canOpen(
  entries: readonly NavEntry[],
  context: SessionContext,
  href: string,
): boolean {
  const best = entryAt(entries, href);
  return best === undefined ? false : isEntryVisible(best, context);
}

/** Is the page of `href` part of a module that is off in the project? Then it does not exist (404), for anybody. */
export function moduleOffAt(
  entries: readonly NavEntry[],
  context: SessionContext,
  href: string,
): boolean {
  const best = entryAt(entries, href);
  return best?.module !== undefined && !hasModule(context, best.module);
}
