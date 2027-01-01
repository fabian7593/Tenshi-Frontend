import "server-only";
import { z } from "zod";
import { envelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";

/**
 * `POST /privacy/consents/batch`: accepts several consents in one transaction (all or none). Each one carries the
 * version of the text in force, which the backend named; one that is not valid refuses the whole batch with `400`.
 */
export async function acceptConsents(
  session: SessionData,
  consents: readonly { type: string; version: string }[],
): Promise<Result<true, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/privacy/consents/batch",
    accessToken: session.at,
    body: { consents: consents.map(({ type, version }) => ({ type, version })) },
    schema: envelope(z.unknown()),
  });
  return result.ok ? { ok: true, value: true } : result;
}

/** `PUT /me/profile` with only the answer about the news: the backend keeps the consent and its version. */
export async function answerNews(
  session: SessionData,
  wanted: boolean,
): Promise<Result<true, ApiError>> {
  const result = await tenshi().request({
    method: "PUT",
    path: "/me/profile",
    accessToken: session.at,
    body: { news_emails: wanted },
    schema: envelope(z.unknown()),
  });
  return result.ok ? { ok: true, value: true } : result;
}
