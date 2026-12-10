/**
 * What a list of companies (the switcher, the "Companies" tab) shows for the role of the person there: its name, which
 * the backend already sends in the language of the page for the roles Tenshi ships, and as it was written when a company
 * named the role. The web translates nothing here, and it never shows a code such as `org_owner`: it means nothing to a
 * person, so a role that no longer exists (no name) shows no label.
 */
export function roleLabelOf(item: { roleName?: string | null }): string | null {
  return item.roleName?.trim() || null;
}
