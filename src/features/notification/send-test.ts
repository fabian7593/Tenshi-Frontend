"use server";

import { requireContext } from "@/features/auth/server";
import { can } from "@/lib/session";
import { getNotification } from "./dal/notification.generated";
import { sendTestNotification } from "./dal/send-test";

const ID_PATTERN = /^[\w-]{1,100}$/;

/** What the button shows: the channels used, or why nothing was sent. */
export type SendTestState =
  | { ok: true; channels: string[] }
  | { ok: false; error: "forbidden" | "invalid" | "notFound" | "rateLimited" | "unavailable" };

/**
 * `POST /Notification/send_test`: sends the notification to the person who calls it (needs `notification.update`). `id` is
 * one version, so its language is sent too: the test is the text on the screen, not the one of the person's language.
 */
export async function sendTestNotificationAction(id: string): Promise<SendTestState> {
  const access = await requireContext();
  if (!can(access.context, "notification.update")) return { ok: false, error: "forbidden" };
  if (!ID_PATTERN.test(id)) return { ok: false, error: "invalid" };
  const found = await getNotification(access.session, id);
  if (!found.ok)
    return {
      ok: false,
      error: found.error.kind === "http" && found.error.status === 404 ? "notFound" : "unavailable",
    };
  const code = found.value.code;
  if (code === undefined || code === null || code === "") return { ok: false, error: "invalid" };
  const result = await sendTestNotification(access.session, code, found.value.language ?? null);
  if (result.ok) return { ok: true, channels: result.value };
  if (result.error.kind !== "http") return { ok: false, error: "unavailable" };
  if (result.error.status === 429) return { ok: false, error: "rateLimited" };
  if (result.error.status === 403) return { ok: false, error: "forbidden" };
  if (result.error.status === 404) return { ok: false, error: "notFound" };
  return { ok: false, error: "unavailable" };
}
