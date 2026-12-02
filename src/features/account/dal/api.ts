import "server-only";
import { z } from "zod";
import {
  envelope,
  tenshi,
  type ApiError,
  type HttpMethod,
  type Output,
  type Result,
} from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";

export type { ApiError };

export const anyEnvelope = envelope(z.unknown());

/** A call of the signed-in user: the session brings the token. Every DAL of the account goes through here. */
export async function authed<S extends z.ZodType>(
  session: SessionData,
  method: HttpMethod,
  path: string,
  schema: S,
  options: { body?: unknown; query?: Record<string, string | number | boolean | undefined> } = {},
): Promise<Result<Output<S>, ApiError>> {
  return tenshi().request({
    method,
    path,
    accessToken: session.at,
    body: options.body,
    query: options.query,
    schema,
  });
}

/** Message the backend gave in `info` of a refusal (it says what to fix), or null. */
export function infoOf(error: ApiError): string | null {
  if (error.kind !== "http") return null;
  const parsed = z.object({ info: z.string().min(1).max(300) }).safeParse(error.body);
  return parsed.success ? parsed.data.info : null;
}
