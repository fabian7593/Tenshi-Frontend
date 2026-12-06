"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { can } from "@/lib/session";
import { writeSessionCookie } from "@/lib/session/write";
import { createSessionData, type SessionData } from "@/lib/session/payload";
import { loadSaas, requireContext } from "@/features/auth/server";
import { closeCompany, renameCompany, undoClose } from "../dal/company";
import {
  endSupportVisit,
  getCompany,
  reactivateCompany,
  startSupportVisit,
  suspendCompany,
} from "../dal/console";
import { COMPANY_ID, blockedBySupport } from "../console-rules";
import { readCompanyName, readReason, type CompanyState } from "../schemas";

/**
 * The actions of the platform console of the companies. Each one asks the session for its permission first (hiding a
 * button is comfort; this is the closed door) and checks the id and the text it got from the browser; the backend
 * judges again. A failure comes back as the codes of the backend, never its `info`.
 */

const NO_PERMISSION: ErrorView = { kind: "forbidden" };
const NOT_FOUND: ErrorView = { kind: "notFound" };

const failed = (error: Parameters<typeof errorViewOf>[0]): CompanyState => ({
  view: errorViewOf(error),
});

/** The person and the id for an action of the console, or the failure to return. */
async function gate(
  id: unknown,
  permission: string,
): Promise<
  | { ok: true; session: SessionData; id: string; supportAccess: "off" | "read" | "write" }
  | { ok: false; state: CompanyState }
> {
  const { session, context } = await requireContext();
  const blocked = blockedBySupport(context.support?.mode ?? null, permission);
  if (!can(context, permission) || blocked !== null)
    return { ok: false, state: { view: NO_PERMISSION } };
  if (typeof id !== "string" || !COMPANY_ID.test(id))
    return { ok: false, state: { view: NOT_FOUND } };
  const saas = await loadSaas();
  return { ok: true, session, id, supportAccess: saas.supportAccess };
}

/** Renames any company (`PUT /organization/edit?id=`). Needs `organization.update`; only the platform may name another one. */
export async function renameCompanyByIdAction(
  id: string,
  _previous: CompanyState,
  formData: FormData,
): Promise<CompanyState> {
  const door = await gate(id, "organization.update");
  if (!door.ok) return door.state;
  const name = readCompanyName(formData.get("name"));
  if (!name.ok) return { view: name.view };
  const result = await renameCompany(door.session, name.name, door.id);
  if (!result.ok) return failed(result.error);
  revalidatePath("/platform/organizations", "layout");
  return { ok: true };
}

/** Suspends a company with a reason (`POST /organization/suspend`). Needs `organization.suspend`. */
export async function suspendCompanyAction(
  id: string,
  _previous: CompanyState,
  formData: FormData,
): Promise<CompanyState> {
  const door = await gate(id, "organization.suspend");
  if (!door.ok) return door.state;
  const reason = readReason(formData.get("reason"));
  if (!reason.ok) return { view: reason.view };
  const result = await suspendCompany(door.session, door.id, reason.reason);
  if (!result.ok) return failed(result.error);
  revalidatePath("/platform/organizations", "layout");
  return { ok: true };
}

/** Reactivates a suspended company (`POST /organization/reactivate`). Needs `organization.suspend`. */
export async function reactivateCompanyAction(id: string): Promise<CompanyState> {
  const door = await gate(id, "organization.suspend");
  if (!door.ok) return door.state;
  const result = await reactivateCompany(door.session, door.id);
  if (!result.ok) return failed(result.error);
  revalidatePath("/platform/organizations", "layout");
  return { ok: true };
}

/**
 * Closes any company (`DELETE /organization/delete?id=`). The typed name is checked here against the name the backend
 * has (the dialog is comfort). The people of the platform are not inside that company, so their session stays.
 */
export async function closeCompanyByIdAction(id: string, typed: string): Promise<CompanyState> {
  const door = await gate(id, "organization.close");
  if (!door.ok) return door.state;
  const company = await getCompany(door.session, door.id);
  if (!company.ok) return failed(company.error);
  if (typed.trim() !== company.value.name.trim())
    return { view: { kind: "refused", issues: [{ field: "name", code: "invalid" }] } };
  const result = await closeCompany(door.session, door.id);
  if (!result.ok) return failed(result.error);
  revalidatePath("/platform/organizations", "layout");
  return { ok: true, closesAt: result.value.closesAt };
}

/** Cancels the scheduled closing of any company (`POST /organization/close_undo?id=`). Needs `organization.close`. */
export async function undoCloseByIdAction(id: string): Promise<CompanyState> {
  const door = await gate(id, "organization.close");
  if (!door.ok) return door.state;
  const result = await undoClose(door.session, door.id);
  if (!result.ok) return failed(result.error);
  revalidatePath("/platform/organizations", "layout");
  return { ok: true };
}

/**
 * Enters a company as support (`POST /organization/support_session`): the backend answers new tokens marked as a
 * visit, the cookie is replaced (as the company switcher does) and the person lands in the company. The project must
 * allow it (`support_access` is not `off`); the reason is kept by the backend, audited and shown to the owner.
 */
export async function startSupportAction(
  id: string,
  _previous: CompanyState,
  formData: FormData,
): Promise<CompanyState> {
  const door = await gate(id, "organization.support_access");
  if (!door.ok) return door.state;
  if (door.supportAccess === "off") return { view: NOT_FOUND };
  const reason = readReason(formData.get("reason"));
  if (!reason.ok) return { view: reason.view };
  const visit = await startSupportVisit(door.session, door.id, reason.reason);
  if (!visit.ok) return failed(visit.error);
  const next = createSessionData(visit.value, Date.now(), door.session.locale);
  await writeSessionCookie({ ...next, created: door.session.created });
  return redirect("/org");
}

/** Leaves the visit (`POST /organization/support_session/end`): new tokens without a company, and back to the console. */
export async function endSupportAction(): Promise<void> {
  const { session, context } = await requireContext();
  if (context.support === null) return redirect("/platform/organizations");
  const ended = await endSupportVisit(session);
  if (!ended.ok) return redirect("/platform/organizations");
  const next = createSessionData(ended.value, Date.now(), session.locale);
  await writeSessionCookie({ ...next, created: session.created });
  return redirect("/platform/organizations");
}
