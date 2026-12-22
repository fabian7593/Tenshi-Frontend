/** What the screens of the AI do when the platform or the plan leaves out one of its pieces. */

/**
 * The platform turned the agents off (`AI.FEATURES`), and the menu still leads to their section: it opens on its tasks when
 * they are on ("tasks"), else it is not there (null). The runs are of the agents: they go with them.
 */
export function sectionWithoutAgents(pieces: Readonly<Record<string, string>>): "tasks" | null {
  return pieces.tasks === "off" ? null : "tasks";
}

/**
 * Whether the person may change the plan that leaves out a piece of the AI: with the billing on, whoever pays it (the account
 * itself without companies; in a company, who has its billing).
 */
export function paysThePlan(
  billing: boolean,
  tenancy: "single" | "multi",
  companyBilling: boolean,
): boolean {
  return billing && (tenancy === "single" || companyBilling);
}
