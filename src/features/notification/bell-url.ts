/**
 * Where a notification may take the person. Only a path of this same site is followed; an address of another
 * site (or anything that a browser could read as one: `//host`, `\\host`, `javascript:`) is never opened from a
 * notification, because its text comes from the backend and not from the person.
 */
export function internalPath(url: string | null | undefined): string | null {
  if (url === null || url === undefined) return null;
  const value = url.trim();
  if (!value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u001f]/.test(value))
    return null;
  return value;
}

/**
 * Where a notice of the system goes when its definition has no `action_url` (backend 2.1p sends the plan-fit notices
 * without one): what did not fit the plan was paused → the plans, to move up or adjust; your access is on pause → your
 * companies. A link the backend sends always wins.
 */
const FALLBACK_PATHS: Readonly<Record<string, string>> = {
  PLAN_FIT_PAUSED: "/billing/plans",
  PLAN_FIT_MEMBER_PAUSED: "/account/companies",
};

/** The page a notification opens: the backend's own link (only a path of this site), else the one of its code. */
export function notificationPath(item: {
  action_url?: string | null;
  notification_code?: string | null;
}): string | null {
  const own = internalPath(item.action_url);
  if (own !== null) return own;
  const code = item.notification_code ?? "";
  return Object.hasOwn(FALLBACK_PATHS, code) ? (FALLBACK_PATHS[code] ?? null) : null;
}

/** "9+" when there are more than nine unread; empty when there are none. */
export function badgeText(unread: number): string {
  if (unread <= 0) return "";
  return unread > 9 ? "9+" : String(unread);
}
