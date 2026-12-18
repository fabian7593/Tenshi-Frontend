import "server-only";
import { z } from "zod";
import { envelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";

/** One question to a model, as it was counted: for the chat, for a form, and what it cost. */
export interface AiCall {
  /** `chat`, `form:<key>`... */
  purpose: string;
  credits: number;
  ok: boolean;
}

const callWire = z.object({
  purpose: z.string(),
  credits: z.number().nullish(),
  status: z.string(),
});

/** As many as the two readers need: the last attempts of a form, and enough questions to say what one usually costs. */
const LATEST = 20;

/** `GET /ai/usage`: my latest calls, the newest first. [userId] is me: without it the platform would read everybody's. */
export async function getMyCalls(
  session: SessionData,
  userId: string,
): Promise<Result<AiCall[], ApiError>> {
  const result = await tenshi().request({
    path: "/ai/usage",
    accessToken: session.at,
    query: { page: 1, size: LATEST, user_id: userId },
    schema: envelope(z.object({ rows: z.array(callWire) })),
  });
  if (!result.ok) return result;
  return ok(
    result.value.data.rows.map((call) => ({
      purpose: call.purpose,
      credits: call.credits ?? 0,
      ok: call.status === "ok",
    })),
  );
}
