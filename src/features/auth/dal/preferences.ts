import "server-only";
import { z } from "zod";
import { envelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";

export interface PreferenceChange {
  /** Language of the interface and the emails. */
  language?: string;
  theme?: "light" | "dark" | "system";
}

/** `PUT /me/preferences`: all the keys are checked and saved together by the backend. */
export async function savePreferences(
  session: SessionData,
  change: PreferenceChange,
): Promise<Result<unknown, ApiError>> {
  return tenshi().request({
    method: "PUT",
    path: "/me/preferences",
    body: change,
    accessToken: session.at,
    schema: envelope(z.unknown()),
  });
}
