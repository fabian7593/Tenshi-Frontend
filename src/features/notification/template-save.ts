"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireContext } from "@/features/auth/server";
import { errorViewOf } from "@/lib/api-error";
import { can } from "@/lib/session";
import { fieldErrorsOf } from "@/lib/validation";
import { editNotification } from "./dal/notification.generated";
import { addVersion, listVersions } from "./dal/versions";
import { notificationAddInput, notificationEditInput } from "./schemas.generated";
import type { TemplateState } from "./template-actions";

/** The language of what could not be saved; `null`: the code or what every version shares. */
export interface TemplateFailure {
  language: string | null;
  state: Exclude<TemplateState, { ok: true }>;
}
/** The languages that were saved, in order, and where it stopped. */
export interface SavedTemplate {
  saved: string[];
  failure: TemplateFailure | null;
}

const ID_PATTERN = /^[\w-]{1,100}$/;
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
const codeInput = notificationAddInput.pick({ code: true });
const input = z.object({
  /** It does not exist yet: the first version creates it. */
  isNew: z.boolean(),
  code: z.string(),
  settings: settingsInput.nullable(),
  /** Any version of the notification, to change what they share; `null` in a new one. */
  sharedId: z.string().regex(ID_PATTERN).nullable(),
  versions: z
    .array(
      z.object({
        id: z.string().regex(ID_PATTERN).nullable(),
        language: z.string().min(2).max(10),
        texts: z.record(z.string(), z.unknown()),
      }),
    )
    .max(50),
});

const stopped = (
  language: string | null,
  state: TemplateFailure["state"],
  saved: string[] = [],
): SavedTemplate => ({ saved, failure: { language, state } });

/**
 * Saves several versions of a notification at once, and what they share: a new one with all its languages, or the ones
 * somebody changed. Everything is checked before the first one is written. The backend has a route per version, so they go
 * one by one, the first of a new one with the type and the design; when one is refused it stops there and says which ones
 * were saved, and the person goes on from that one.
 */
export async function saveTemplateAction(template: unknown): Promise<SavedTemplate> {
  const { session, context } = await requireContext();
  const parsed = input.safeParse(template);
  if (!parsed.success) return stopped(null, { ok: false, view: { kind: "refused" } });
  const { isNew, settings, sharedId, versions } = parsed.data;
  const creates = versions.some((version) => version.id === null);
  const updates = versions.some((version) => version.id !== null) || (!isNew && settings !== null);
  if (
    (creates && !can(context, "notification.create")) ||
    (updates && !can(context, "notification.update"))
  )
    return stopped(null, { ok: false, view: { kind: "forbidden" } });

  const code = codeInput.safeParse(parsed.data);
  if (!code.success) return stopped(null, { ok: false, fields: fieldErrorsOf(code.error) });
  const ready: { id: string | null; language: string; texts: z.infer<typeof textsInput> }[] = [];
  for (const { id, language, texts } of versions) {
    const read = textsInput.safeParse(texts);
    if (!read.success) return stopped(language, { ok: false, fields: fieldErrorsOf(read.error) });
    ready.push({ id, language, texts: read.data });
  }

  if (isNew) {
    // The backend takes a code that exists in another language as one more version of it: here it would change somebody else's
    const found = await listVersions(session, code.data.code);
    if (found.ok && found.value.length > 0)
      return stopped(null, {
        ok: false,
        view: { kind: "refused", reason: "code_exists", field: "code" },
      });
    if (!found.ok && !(found.error.kind === "http" && found.error.status === 404))
      return stopped(null, { ok: false, view: errorViewOf(found.error) });
  }

  const saved: string[] = [];
  if (!isNew && settings !== null && sharedId !== null) {
    const result = await editNotification(session, sharedId, settings);
    if (!result.ok) return stopped(null, { ok: false, view: errorViewOf(result.error) });
  }
  for (const [index, { id, language, texts }] of ready.entries()) {
    const shared = isNew && index === 0 && settings !== null ? settings : {};
    const result =
      id === null
        ? await addVersion(session, { code: code.data.code, language, ...shared, ...texts })
        : await editNotification(session, id, texts);
    if (!result.ok) {
      if (saved.length > 0) revalidatePath("/platform/notification", "layout");
      return stopped(language, { ok: false, view: errorViewOf(result.error) }, saved);
    }
    saved.push(language);
  }
  revalidatePath("/platform/notification", "layout");
  return { saved, failure: null };
}
