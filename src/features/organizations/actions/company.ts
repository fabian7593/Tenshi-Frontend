"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { can } from "@/lib/session";
import {
  clearInvitationToken,
  clearSessionCookie,
  readInvitationToken,
  readPlanIntent,
  writeClosingHidden,
} from "@/lib/session/write";
import { enterCompany, requireContext, requireGuestContext } from "@/features/auth/server";
import { currentCompanySite } from "@/features/site/server";
import type { SessionData } from "@/lib/session/payload";
import { OTHER_SITE, SITE_ACCESS_PATH } from "@/lib/site";
import {
  acceptInvitation,
  acceptMyInvitation,
  addCompany,
  closeCompany,
  leaveCompany,
  renameCompany,
  undoClose,
} from "../dal/company";
import { readLinkInvitation } from "../dal/link-invitation";
import { canHideClosing, closingStamp } from "../closing-hidden";
import { readCompanyName, type CompanyState } from "../schemas";

const NO_PERMISSION: ErrorView = { kind: "forbidden" };

const failed = (error: Parameters<typeof errorViewOf>[0]): CompanyState => ({
  view: errorViewOf(error),
});

/**
 * Creates a company (`POST /organization/add`), enters it (`POST /me/organization`) and goes to the start page. It is
 * the one action behind the "Create your company" screen and the dialog of the switcher: the backend decides if the
 * account may (`creation_not_allowed`, `organization_limit`) and the form shows the text of its code. A visitor who
 * chose a plan on the price page goes on to the screen that chooses it, now that the company exists.
 */
export async function createCompanyAction(
  _previous: CompanyState,
  formData: FormData,
): Promise<CompanyState> {
  const { session, context } = await requireContext();
  // Nobody creates companies at the own domain of one: a new company would open only at the main address
  if ((await currentCompanySite()) !== null)
    return { view: { kind: "refused", reason: "creation_not_allowed" } };
  const name = readCompanyName(formData.get("name"));
  if (!name.ok) return { view: name.view };
  const created = await addCompany(session, name.name);
  if (!created.ok) return failed(created.error);
  const entered = await enterCompany(session, created.value.id);
  if (!entered.ok) return failed(entered.error);
  // The plan chosen lives on the server (`plan_intent`); the cookie of this browser is only the fallback
  const chose =
    context.modules.has("billing") &&
    (context.planIntent !== null || (await readPlanIntent()) !== null);
  return redirect(chose ? "/billing/plans" : "/app");
}

/** Renames the company of the session (`PUT /organization/edit`). Needs `organization.update`. */
export async function renameCompanyAction(
  _previous: CompanyState,
  formData: FormData,
): Promise<CompanyState> {
  const { session, context } = await requireContext();
  if (!can(context, "organization.update")) return { view: NO_PERMISSION };
  const name = readCompanyName(formData.get("name"));
  if (!name.ok) return { view: name.view };
  const result = await renameCompany(session, name.name);
  if (!result.ok) return failed(result.error);
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Closes the company: on the last paid day when a period is paid ahead, at once otherwise. The typed name is checked
 * here too (the dialog is a comfort, this is the closed door). When it closes at once the sessions of the company end
 * and the person goes back to sign in.
 */
export async function closeCompanyAction(typed: string): Promise<CompanyState> {
  const { session, context } = await requireContext();
  if (!can(context, "organization.close") || context.organization === null)
    return { view: NO_PERMISSION };
  if (typed.trim() !== context.organization.name.trim())
    return { view: { kind: "refused", issues: [{ field: "name", code: "invalid" }] } };
  const result = await closeCompany(session, context.organization.id);
  if (!result.ok) return failed(result.error);
  if (result.value.status === "closed") {
    await clearSessionCookie();
    return redirect("/sign-in?left=1");
  }
  revalidatePath("/", "layout");
  return { ok: true, closesAt: result.value.closesAt };
}

/** Cancels a scheduled closing (`POST /organization/close_undo`). Needs `organization.close`. */
export async function undoCloseAction(): Promise<CompanyState> {
  const { session, context } = await requireContext();
  if (!can(context, "organization.close") || context.organization === null)
    return { view: NO_PERMISSION };
  const result = await undoClose(session, context.organization.id);
  if (!result.ok) return failed(result.error);
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Hides the closing notice of the company of the session for its closing date (a cookie until the closing day). The id
 * and the date come from the session context, never from the browser. In the last 7 days it cannot be hidden.
 */
export async function hideClosingNoticeAction(): Promise<void> {
  const { context } = await requireContext();
  const organization = context.organization;
  if (organization === null || organization.closesAt === null) return;
  if (!canHideClosing(organization.closesAt)) return;
  await writeClosingHidden(
    organization.id,
    organization.closesAt,
    closingStamp(organization.closesAt),
  );
  revalidatePath("/", "layout");
}

/**
 * The person leaves the company they work in. The backend ends their sessions there, so the web session ends too and
 * the person signs in again. The last owner cannot leave (`last_owner`).
 */
export async function leaveCompanyAction(): Promise<CompanyState> {
  const { session, context } = await requireContext();
  if (context.organization === null) return { view: NO_PERMISSION };
  const result = await leaveCompany(session, context.organization.id);
  if (!result.ok) return failed(result.error);
  await clearSessionCookie();
  return redirect("/sign-in?left=1");
}

/**
 * Enters the company the person just joined. At the own domain of a company the invitation may be of another one: they
 * joined it, and it does not open at this address, so the page that says so is the next one.
 */
async function enterJoined(session: SessionData, organizationId: string): Promise<CompanyState> {
  const entered = await enterCompany(session, organizationId);
  if (entered.ok) return redirect("/app");
  const view = errorViewOf(entered.error);
  return view.reason === OTHER_SITE ? redirect(SITE_ACCESS_PATH) : { view };
}

/** Joins the company of the invitation the person opened (the token waits in a cookie), then enters it. */
export async function joinInvitationAction(): Promise<CompanyState> {
  const { session } = await requireGuestContext();
  const token = await readInvitationToken();
  if (token === null) return { view: { kind: "refused", reason: "not_found" } };
  const accepted = await acceptInvitation(session, token);
  if (!accepted.ok) {
    const view = errorViewOf(accepted.error);
    // A used, expired or canceled invitation will not work later: forget it, the form says why once
    if (view.reason?.startsWith("invitation_") === true) await clearInvitationToken();
    return { view };
  }
  await clearInvitationToken();
  return enterJoined(session, accepted.value.organizationId);
}

/**
 * Joins with one invitation of the list of the account (`GET /me/invitations`, no token), then enters the company. A
 * refusal (used, expired, canceled, no seats) is answered with its code and the row says why.
 */
export async function joinMyInvitationAction(invitationId: unknown): Promise<CompanyState> {
  const { session } = await requireGuestContext();
  // A server action takes anything from the browser: only a plain id goes into the path of the backend
  if (typeof invitationId !== "string" || !/^\d{1,18}$/.test(invitationId))
    return { view: { kind: "refused", reason: "not_found" } };
  const accepted = await acceptMyInvitation(session, invitationId);
  if (!accepted.ok) return failed(accepted.error);
  // The link that brought them may be this same invitation: used now, it must not come back on the next sign-in
  const token = await readInvitationToken();
  const link = token === null ? null : await readLinkInvitation(token);
  if (link?.kind === "gone" || (link?.kind === "found" && link.id === invitationId))
    await clearInvitationToken();
  return enterJoined(session, accepted.value.organizationId);
}

/** Forgets the invitation the person does not want. */
export async function dismissInvitationAction(): Promise<void> {
  await requireGuestContext();
  await clearInvitationToken();
  revalidatePath("/welcome");
}
