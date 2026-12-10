import "server-only";
import { z } from "zod";
import { envelope, ok, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import { notificationWire, type NotificationRow } from "../schemas.generated";

/** `GET /Notification/versions?code=`: every version of a notification, the oldest first. */
export async function listVersions(
  session: SessionData,
  code: string,
): Promise<Result<NotificationRow[], ApiError>> {
  const result = await tenshi().request({
    path: "/Notification/versions",
    accessToken: session.at,
    query: { code },
    schema: envelope(z.array(notificationWire)),
  });
  return result.ok ? ok(result.value.data) : result;
}

/**
 * `POST /Notification/add` with a code that exists and another language: writes its version in that language. The type, the
 * email template and "send by email" come from the notification, so they are not sent.
 */
export async function addVersion(
  session: SessionData,
  body: { code: string; language: string } & Record<string, unknown>,
): Promise<Result<true, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/Notification/add",
    accessToken: session.at,
    body,
    schema: envelope(z.unknown()),
  });
  return result.ok ? ok(true) : result;
}
