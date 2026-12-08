import "server-only";
import type { SaasFlags } from "@/lib/capabilities";
import type { SessionContext } from "@/lib/session";
import type { SessionData } from "@/lib/session/payload";
import { loadClients } from "./dal/clients";
import { isAgency } from "./rules";

/** What the shell layout reads from the agency: the client spaces the person may enter, and whether the tabs show. */
export { listEnterable } from "./dal/access";

/**
 * Whether the Clients and Team access tabs show. An agency (it has clients) shows them with no question. A company with
 * none yet is `standard` to the backend, and so is a client space: only the backend can tell them apart, by answering
 * 404 on the clients route of a client space. So a standard company asks once, with the smallest page.
 */
export async function clientsTabsShow(
  session: SessionData,
  context: SessionContext,
  saas: Pick<SaasFlags, "subAccounts">,
): Promise<boolean> {
  if (!isAgency(context, saas)) return false;
  if (context.organization?.kind === "agency") return true;
  const probe = await loadClients(session, { page: 1, size: 1 });
  return probe.ok;
}
