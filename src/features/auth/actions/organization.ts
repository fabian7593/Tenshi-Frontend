"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { reasonOfError } from "@/lib/api-error";
import { readSession } from "@/lib/session/server";
import { enterCompany } from "../dal/enter-company";

/** Where a person goes when the client space they chose is paused: their companies, with a notice that says why. */
const PAUSED_SWITCH_HREF = "/account/companies?paused=1";

/**
 * Organization switcher: the backend answers new tokens and the cookie is replaced. A failed switch (the company closed,
 * the person was removed) keeps the session as it was. A client space its agency paused (`409 workspace_paused`) sends
 * the person to their companies with a clear notice, never to a raw error.
 */
export async function switchOrganizationAction(organizationId: string): Promise<void> {
  const parsed = z.string().min(1).max(64).safeParse(organizationId);
  const session = await readSession();
  if (!parsed.success || session === null) return redirect("/sign-in");
  const entered = await enterCompany(session, parsed.data);
  if (!entered.ok && reasonOfError(entered.error) === "workspace_paused")
    return redirect(PAUSED_SWITCH_HREF);
  return redirect("/app");
}
