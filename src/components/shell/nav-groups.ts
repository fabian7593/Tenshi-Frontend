import { NAV_SUBGROUPS, type NavArea, type NavSubgroup } from "@/lib/session/nav";

/** One part of the menu of an area: an entry alone, or a group that folds (two entries or more). */
export type NavPart<E> =
  { kind: "entry"; entry: E } | { kind: "group"; key: string; group: NavSubgroup; entries: E[] };

/** The key of a group in the cookie and in the page: `area.group`. */
export function groupKey(area: NavArea, group: NavSubgroup): string {
  return `${area}.${group}`;
}

/**
 * The parts of an area, in order: the entries without a group first (in their order), then the groups in the order of
 * `NAV_SUBGROUPS`. A group with one entry is that entry alone; an empty group is not there (spec 130, d3).
 */
export function navParts<E extends { group?: NavSubgroup }>(
  area: NavArea,
  entries: readonly E[],
): NavPart<E>[] {
  const parts: NavPart<E>[] = entries
    .filter((entry) => entry.group === undefined)
    .map((entry) => ({ kind: "entry", entry }));
  for (const group of NAV_SUBGROUPS) {
    const inGroup = entries.filter((entry) => entry.group === group);
    const [only] = inGroup;
    if (inGroup.length === 1 && only !== undefined) parts.push({ kind: "entry", entry: only });
    if (inGroup.length > 1)
      parts.push({ kind: "group", key: groupKey(area, group), group, entries: inGroup });
  }
  return parts;
}

const KEY_PATTERN = /^(app|org|platform|account)\.(people|business|ai|operations|integrations)$/;

/** The folded groups kept in the cookie: only well formed keys, without repeats. */
export function foldedGroupsOf(cookie: string | undefined): string[] {
  if (cookie === undefined || cookie === "") return [];
  const keys = decodeURIComponent(cookie)
    .split(",")
    .map((key) => key.trim())
    .filter((key) => KEY_PATTERN.test(key));
  return [...new Set(keys)];
}
