import "server-only";
import { z } from "zod";
import { envelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";

export interface PreferenceChange {
  /** Language of the interface and the emails. */
  language?: string;
  theme?: "light" | "dark" | "system";
}

/**
 * `PUT /me/preferences`: all the keys are checked and saved together by the backend. A backend with the module `preferences`
 * off has no such route (404): there the language is kept in the account (`PUT /me/profile`), which is the one of the emails
 * too, and the theme stays in this browser.
 */
export async function savePreferences(
  session: SessionData,
  change: PreferenceChange,
): Promise<Result<unknown, ApiError>> {
  const put = (path: string, body: PreferenceChange) =>
    tenshi().request({
      method: "PUT",
      path,
      body,
      accessToken: session.at,
      schema: envelope(z.unknown()),
    });
  const saved = await put("/me/preferences", change);
  if (saved.ok || saved.error.kind !== "http" || saved.error.status !== 404) return saved;
  return change.language === undefined
    ? { ok: true, value: null }
    : put("/me/profile", { language: change.language });
}
