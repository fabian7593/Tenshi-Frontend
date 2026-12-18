import "server-only";
import { z } from "zod";
import { envelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import { languageHeader } from "@/lib/i18n/backend-language";
import type { SessionData } from "@/lib/session/payload";
import type { NoticeChannel, NoticeTopic } from "../schemas";

const choiceWire = z.object({ on: z.boolean(), fixed: z.boolean() }).nullable();
const topicsWire = envelope(
  z.object({
    topics: z.array(
      z.object({
        key: z.string(),
        name: z.string(),
        description: z.string(),
        email: choiceWire,
        in_app: choiceWire,
      }),
    ),
  }),
);

/** `GET /me/notices` (backend 3.2.1): the notices this person may receive, by topic, in the language of the page. */
export async function loadNoticeTopics(
  session: SessionData,
): Promise<Result<NoticeTopic[], ApiError>> {
  const result = await tenshi().request({
    method: "GET",
    path: "/me/notices",
    accessToken: session.at,
    headers: await languageHeader(),
    schema: topicsWire,
  });
  return result.ok
    ? {
        ok: true,
        value: result.value.data.topics.map(({ in_app: inApp, ...topic }) => ({ ...topic, inApp })),
      }
    : result;
}

/** `PUT /me/notices`: one channel of one topic; the backend refuses what nobody can turn off. */
export async function saveNoticeChoice(
  session: SessionData,
  choice: { topic: string; channel: NoticeChannel; on: boolean },
): Promise<Result<unknown, ApiError>> {
  return tenshi().request({
    method: "PUT",
    path: "/me/notices",
    accessToken: session.at,
    headers: await languageHeader(),
    body: {
      topics: { [choice.topic]: { [choice.channel === "inApp" ? "in_app" : "email"]: choice.on } },
    },
    schema: topicsWire,
  });
}
