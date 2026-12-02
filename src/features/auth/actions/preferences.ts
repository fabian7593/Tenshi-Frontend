"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { LOCALES } from "@/lib/i18n/locale";
import { readSession } from "@/lib/session/server";
import { writeLocaleCookie, writeSessionCookie, writeThemeCookie } from "@/lib/session/write";
import { savePreferences } from "../dal/preferences";

const preferenceSchema = z.object({
  language: z.enum(LOCALES as [string, ...string[]]).optional(),
  theme: z.enum(["light", "dark", "system"]).optional(),
});

export type PreferenceResult = { ok: true } | { ok: false; reason: "invalid" | "saveFailed" };

/**
 * Saves the language and/or theme: the cookies change at once (so the page renders with them) and, when there is a
 * session, `PUT /me/preferences` keeps them for the next sign-in. A failed save does not undo the change on screen.
 */
export async function setPreferenceAction(input: unknown): Promise<PreferenceResult> {
  const parsed = preferenceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const { language, theme } = parsed.data;

  if (language !== undefined) await writeLocaleCookie(language);
  if (theme !== undefined) await writeThemeCookie(theme);

  const session = await readSession();
  if (session === null) return { ok: true };
  if (language !== undefined) await writeSessionCookie({ ...session, locale: language });
  const saved = await savePreferences(session, {
    ...(language === undefined ? {} : { language }),
    ...(theme === undefined ? {} : { theme }),
  });
  if (language !== undefined) revalidatePath("/", "layout");
  return saved.ok ? { ok: true } : { ok: false, reason: "saveFailed" };
}
