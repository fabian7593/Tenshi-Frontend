"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { can } from "@/lib/session";
import { fieldErrorsOf, type FieldErrors } from "@/lib/validation";
import { requireContext } from "@/features/auth/server";
import { deleteNotification, editNotification } from "./dal/notification.generated";
import { addVersion, restoreVersion } from "./dal/versions";
import { notificationAddInput, notificationEditInput } from "./schemas.generated";

/**
 * The actions of the editor with one version per language. Each one asks the session for its permission first; the backend
 * decides. A failure comes back as codes (the wrong fields, or why it was refused), never as the `info` of the backend.
 */
export type TemplateState =
  { ok: true } | { ok: false; fields: FieldErrors } | { ok: false; view: ErrorView };

const FORBIDDEN: TemplateState = { ok: false, view: { kind: "forbidden" } };
const REFUSED: TemplateState = { ok: false, view: { kind: "refused" } };
const ID_PATTERN = /^[\w-]{1,100}$/;

/** The texts of one version: the subject and the body of the email are required, as in the contract. */
const textsInput = notificationAddInput.pick({
  subject: true,
  email_message: true,
  notification_message: true,
  another_message: true,
  action_text: true,
  action_url: true,
  text_from_email_message_json: true,
});
const settingsInput = notificationEditInput.pick({
  type: true,
  email_template: true,
  required_send_email: true,
});
const placeInput = z.object({
  /** `null`: the version is not written yet. */
  id: z.string().regex(ID_PATTERN).nullable(),
  code: z.string().min(1).max(60),
  language: z.string().min(2).max(10),
});

/** The list and every open editor read again what changed. */
const changed = () => {
  revalidatePath("/platform/notification", "layout");
};

/** Saves the texts of one version (`notification.update`), or writes it when it did not exist (`notification.create`). */
export async function saveVersionAction(place: unknown, texts: unknown): Promise<TemplateState> {
  const { session, context } = await requireContext();
  const where = placeInput.safeParse(place);
  if (!where.success) return REFUSED;
  const { id, code, language } = where.data;
  if (!can(context, id === null ? "notification.create" : "notification.update")) return FORBIDDEN;
  const parsed = textsInput.safeParse(texts);
  if (!parsed.success) return { ok: false, fields: fieldErrorsOf(parsed.error) };
  const result =
    id === null
      ? await addVersion(session, { code, language, ...parsed.data })
      : await editNotification(session, id, parsed.data);
  if (!result.ok) return { ok: false, view: errorViewOf(result.error) };
  changed();
  return { ok: true };
}

/** Saves what every version shares: the backend changes it in all of them, whichever id is sent. */
export async function saveTemplateSettingsAction(
  id: string,
  settings: unknown,
): Promise<TemplateState> {
  const { session, context } = await requireContext();
  if (!can(context, "notification.update")) return FORBIDDEN;
  const parsed = settingsInput.safeParse(settings);
  if (!parsed.success || !ID_PATTERN.test(id)) return REFUSED;
  const result = await editNotification(session, id, parsed.data);
  if (!result.ok) return { ok: false, view: errorViewOf(result.error) };
  changed();
  return { ok: true };
}

/** A notice the platform sends by itself goes back to its original text in one language (`notification.update`). */
export async function restoreVersionAction(id: string): Promise<TemplateState> {
  const { session, context } = await requireContext();
  if (!can(context, "notification.update")) return FORBIDDEN;
  if (!ID_PATTERN.test(id)) return REFUSED;
  const result = await restoreVersion(session, id);
  if (!result.ok) return { ok: false, view: errorViewOf(result.error) };
  changed();
  return { ok: true };
}

/** Deletes one version (`notification.delete`); the last one takes the notification with it. The screen moves on by itself. */
export async function deleteVersionAction(id: string): Promise<TemplateState> {
  const { session, context } = await requireContext();
  if (!can(context, "notification.delete")) return FORBIDDEN;
  if (!ID_PATTERN.test(id)) return REFUSED;
  const result = await deleteNotification(session, id);
  return result.ok ? { ok: true } : { ok: false, view: errorViewOf(result.error) };
}
