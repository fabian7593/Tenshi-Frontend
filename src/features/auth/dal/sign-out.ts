import "server-only";
import { z } from "zod";
import { envelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";

const emptyEnvelope = envelope(z.unknown());

/** `POST /auth/logout`: the backend revokes this session. The caller clears the cookie whatever the answer. */
export async function logout(
  session: SessionData,
  clientIp: string | undefined,
): Promise<Result<unknown, ApiError>> {
  return tenshi().request({
    method: "POST",
    path: "/auth/logout",
    body: { refresh_token: session.rt },
    accessToken: session.at,
    clientIp,
    schema: emptyEnvelope,
  });
}

/** `POST /auth/logout_all`: every session of the user ends. */
export async function logoutAll(
  session: SessionData,
  clientIp: string | undefined,
): Promise<Result<unknown, ApiError>> {
  return tenshi().request({
    method: "POST",
    path: "/auth/logout_all",
    body: {},
    accessToken: session.at,
    clientIp,
    schema: emptyEnvelope,
  });
}
