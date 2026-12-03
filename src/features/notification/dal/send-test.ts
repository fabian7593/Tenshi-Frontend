import "server-only";
import { z } from "zod";
import { envelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";

const sentWire = z.object({ channels: z.array(z.string()).nullish() });

/** `POST /Notification/send_test`: sends the notification `code` to the person who calls it; answers the channels used. */
export async function sendTestNotification(
  session: SessionData,
  code: string,
): Promise<Result<string[], ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/Notification/send_test",
    accessToken: session.at,
    body: { code },
    schema: envelope(sentWire),
  });
  if (!result.ok) return result;
  return { ok: true, value: result.value.data.channels ?? [] };
}
