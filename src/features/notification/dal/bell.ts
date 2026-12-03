import "server-only";
import { z } from "zod";
import { envelope, listEnvelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";

/** One line of the bell (`GET /usernotification/mine`): the notification of the person who is signed in. */
export const bellItemWire = z.object({
  id: z.number(),
  notification_code: z.string().nullish(),
  type: z.string().nullish(),
  subject: z.string().nullish(),
  notification_message: z.string().nullish(),
  action_url: z.string().nullish(),
  action_text: z.string().nullish(),
  is_read: z.boolean().nullish(),
  created_date: z.string().nullish(),
});
export type BellItem = z.infer<typeof bellItemWire>;

/** `GET /usernotification/mine`: the newest first, one page. */
export async function listMine(
  session: SessionData,
  page: number,
  size: number,
): Promise<Result<{ items: BellItem[]; total: number }, ApiError>> {
  const result = await tenshi().request({
    path: "/usernotification/mine",
    accessToken: session.at,
    query: { page, size },
    schema: listEnvelope(bellItemWire),
  });
  if (!result.ok) return result;
  return {
    ok: true,
    value: {
      items: result.value.data,
      total: result.value.pagination?.total ?? result.value.data.length,
    },
  };
}

/** `GET /usernotification/unread_count`. */
export async function unreadCount(session: SessionData): Promise<Result<number, ApiError>> {
  const result = await tenshi().request({
    path: "/usernotification/unread_count",
    accessToken: session.at,
    schema: envelope(z.object({ unread: z.number() })),
  });
  if (!result.ok) return result;
  return { ok: true, value: result.value.data.unread };
}

/** `PUT /usernotification/mark_read?id=`. */
export async function markRead(
  session: SessionData,
  id: string,
): Promise<Result<unknown, ApiError>> {
  return tenshi().request({
    method: "PUT",
    path: "/usernotification/mark_read",
    accessToken: session.at,
    query: { id },
    schema: envelope(z.unknown()),
  });
}

/** `PUT /usernotification/read_all`. */
export async function readAll(session: SessionData): Promise<Result<unknown, ApiError>> {
  return tenshi().request({
    method: "PUT",
    path: "/usernotification/read_all",
    accessToken: session.at,
    schema: envelope(z.unknown()),
  });
}
