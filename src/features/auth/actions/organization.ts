"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { errorViewOf, reasonOfError, type ErrorView } from "@/lib/api-error";
import { safeReturnTo } from "@/lib/security/return-to";
import { readSession } from "@/lib/session/server";
import { enterCompany } from "../dal/enter-company";

/** Where a person goes when the client space they chose is paused: their companies, with a notice that says why. */
const PAUSED_SWITCH_HREF = "/account/companies?paused=1";
/** Any other company they could not enter: the same page, which has the list as it is now. */
const REFUSED_SWITCH_HREF = "/account/companies?refused=1";

/**
 * Organization switcher: the backend answers new tokens and the cookie is replaced. A failed switch (the company closed,
 * the person was removed) keeps the session as it was and sends the person to their companies with a clear notice, never
 * to a raw error nor back to the same page as if nothing had happened. A client space its agency paused
 * (`409 workspace_paused`) has its own notice.
 */
export async function switchOrganizationAction(organizationId: string): Promise<void> {
  const parsed = z.string().min(1).max(64).safeParse(organizationId);
  const session = await readSession();
  if (!parsed.success || session === null) return redirect("/sign-in");
  const entered = await enterCompany(session, parsed.data);
  if (entered.ok) return redirect("/app");
  return redirect(
    reasonOfError(entered.error) === "workspace_paused" ? PAUSED_SWITCH_HREF : REFUSED_SWITCH_HREF,
  );
}

/**
 * The button of `/open`: enters the company a link belongs to and opens its page ([to], only a page of this web). It
 * answers only when it could not, and then nothing changed.
 */
export async function openInCompanyAction(
  organizationId: string,
  to: string,
): Promise<{ view: ErrorView }> {
  const parsed = z
    .object({ id: z.string().min(1).max(64), to: z.string().max(512) })
    .safeParse({ id: organizationId, to });
  const session = await readSession();
  if (session === null) return redirect("/sign-in");
  if (!parsed.success) return { view: { kind: "notFound" } };
  const entered = await enterCompany(session, parsed.data.id);
  if (entered.ok) return redirect(safeReturnTo(parsed.data.to));
  if (reasonOfError(entered.error) === "workspace_paused") return redirect(PAUSED_SWITCH_HREF);
  return { view: errorViewOf(entered.error) };
}
