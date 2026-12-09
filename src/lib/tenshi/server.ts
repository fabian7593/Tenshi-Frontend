import "server-only";
import { cookies } from "next/headers";
import { getConfig } from "@/lib/config/server";
import { createTenshiClient, type HttpApiError, type TenshiClient } from "./client";
import { encodeNeed, needOf, NEED_COOKIE, NEED_MAX_AGE_SECONDS } from "../need";

let cached: TenshiClient | undefined;

/**
 * A call that came back `402` (or a quota `429`) leaves a note for the browser: the one sheet of the app ("Buy credits",
 * "Change plan" or "wait") opens from it, whichever screen made the call. A Server Action or a route can set a cookie; a
 * page that is only being drawn cannot, and it shows its own error (the note is a help, never a requirement).
 */
async function leaveNeed(error: HttpApiError): Promise<void> {
  const need = needOf(error);
  if (need === null) return;
  try {
    (await cookies()).set(NEED_COOKIE, encodeNeed(need), {
      path: "/",
      maxAge: NEED_MAX_AGE_SECONDS,
      sameSite: "lax",
      // The browser reads it to open the sheet; it carries a code and a date, nothing else
      httpOnly: false,
    });
  } catch {
    // Not in a place that may write cookies
  }
}

/** The client of this process, built from the validated configuration. Used by dal/ files only. */
export function tenshi(): TenshiClient {
  if (cached === undefined) {
    const config = getConfig();
    cached = createTenshiClient({
      baseUrl: config.apiUrl,
      apiKey: config.apiKey,
      timeoutMs: config.apiTimeoutMs,
      trustedProxyKey: config.trustedProxyKey ?? undefined,
      onHttpError: leaveNeed,
    });
  }
  return cached;
}

/** For tests. */
export function resetTenshiForTests(): void {
  cached = undefined;
}
