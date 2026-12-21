"use server";

import { revalidatePath } from "next/cache";
import { loadLocales, requireContext } from "@/features/auth/server";
import { can } from "@/lib/session";
import { reasonOfError } from "@/lib/api-error";
import {
  loadAudiences,
  previewAnnouncement,
  sendAnnouncement,
  sendTestEmail,
  type AnnouncementPreview,
  type Audiences,
  type EmailState,
} from "./dal/email";
import { readAnnouncementDraft, type DraftProblem } from "./schemas";

/** A failed call of the data access (only `dal/` may import `lib/tenshi`). */
type ApiError = Parameters<typeof reasonOfError>[0];

/** The permission of everything on the Email screen (of the platform: the admin of a company never holds it). */
const PERMISSION = "send_mail.create";

export type EmailActionError =
  DraftProblem | "forbidden" | "noRecipients" | "rateLimited" | "unavailable";

function errorOf(error: ApiError): EmailActionError {
  if (error.kind !== "http" || error.status >= 500) return "unavailable";
  if (error.status === 429) return "rateLimited";
  if (error.status === 403) return "forbidden";
  const reason = reasonOfError(error);
  if (reason === "no_recipients") return "noRecipients";
  if (reason === "invalid_audience") return "noAudience";
  return "invalid";
}

async function allowed() {
  const access = await requireContext();
  return can(access.context, PERMISSION) ? access : null;
}

/** "Send a test email": to the address of who asks, now. */
export async function sendTestEmailAction(): Promise<
  | { ok: true; to: string; sent: boolean; state: EmailState }
  | { ok: false; error: EmailActionError }
> {
  const access = await allowed();
  if (access === null) return { ok: false, error: "forbidden" };
  const result = await sendTestEmail(access.session);
  return result.ok ? { ok: true, ...result.value } : { ok: false, error: errorOf(result.error) };
}

/** The plans, and the companies whose name has [search] (up to 20). */
export async function findAudiencesAction(
  search: string,
): Promise<{ ok: true; value: Audiences } | { ok: false; error: EmailActionError }> {
  const access = await allowed();
  if (access === null) return { ok: false, error: "forbidden" };
  const result = await loadAudiences(
    access.session,
    typeof search === "string" ? search.trim().slice(0, 100) : "",
  );
  return result.ok ? result : { ok: false, error: errorOf(result.error) };
}

/** How many people get the draft, and its email in each language. Changes nothing. */
export async function previewAnnouncementAction(
  draft: unknown,
): Promise<{ ok: true; value: AnnouncementPreview } | { ok: false; error: EmailActionError }> {
  const access = await allowed();
  if (access === null) return { ok: false, error: "forbidden" };
  const read = readAnnouncementDraft(draft, await loadLocales());
  if (!read.ok) return { ok: false, error: read.problem };
  const result = await previewAnnouncement(access.session, read.body);
  return result.ok ? result : { ok: false, error: errorOf(result.error) };
}

/** Sends the draft through the queue; the list of the page shows it at once. */
export async function sendAnnouncementAction(
  draft: unknown,
): Promise<{ ok: true; recipients: number } | { ok: false; error: EmailActionError }> {
  const access = await allowed();
  if (access === null) return { ok: false, error: "forbidden" };
  const read = readAnnouncementDraft(draft, await loadLocales());
  if (!read.ok) return { ok: false, error: read.problem };
  const result = await sendAnnouncement(access.session, read.body);
  if (!result.ok) return { ok: false, error: errorOf(result.error) };
  revalidatePath("/platform/email");
  return { ok: true, recipients: result.value.recipients };
}
