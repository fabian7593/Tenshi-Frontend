/**
 * Where a notification may take the person: the `action_url` the backend sends with it (the notices of the system bring
 * a page of this web, such as `/billing`). Only a path of this same site is followed; an address of another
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

/** "9+" when there are more than nine unread; empty when there are none. */
export function badgeText(unread: number): string {
  if (unread <= 0) return "";
  return unread > 9 ? "9+" : String(unread);
}
