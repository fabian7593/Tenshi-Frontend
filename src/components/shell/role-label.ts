/**
 * What a list of companies (the switcher, the "Companies" tab) shows for the role of the person there: the name the
 * company gave the role (backend 2.1m.4 sends it), else the code translated, else the code itself. A code such as
 * `org_owner` or `CUSTOMER` is never the first choice: it means nothing to a person.
 */
export function roleLabelOf(
  item: { role?: string; roleName?: string | null },
  translate: (code: string) => string | null,
): string | null {
  const name = item.roleName?.trim();
  if (name) return name;
  if (item.role === undefined || item.role === "") return null;
  return translate(item.role) ?? item.role;
}
