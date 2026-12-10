import "server-only";
import { clearSessionCookie } from "@/lib/session/write";
import type { SessionData } from "@/lib/session/payload";
import { logout } from "./dal/sign-out";
import { visitorIp } from "./visitor-ip";

/** Closes this session in the backend and forgets its cookie. For actions and route handlers (they may write cookies). */
export async function endSession(session: SessionData): Promise<void> {
  await logout(session, await visitorIp());
  await clearSessionCookie();
}
