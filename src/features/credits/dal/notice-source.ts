import "server-only";
import type { SessionData } from "@/lib/session/payload";
import { getMyCredits, getMyHistory } from "./wallet";

/**
 * What the notices read from the credits: what is available (`GET /me/credits`) and the credits of the last pack bought
 * (the newest `purchase` of the history). `null`: the wallet could not be read (a notice never blocks a page).
 */
export interface CreditsNoticeSource {
  available: number;
  lastPackCredits: number | null;
}

export async function loadCreditsNoticeSource(
  session: SessionData,
): Promise<CreditsNoticeSource | null> {
  const [wallet, purchases] = await Promise.all([
    getMyCredits(session),
    getMyHistory(session, { page: 1, size: 1, type: "purchase" }),
  ]);
  if (!wallet.ok) return null;
  const last = purchases.ok ? (purchases.value.rows[0] ?? null) : null;
  return {
    available: wallet.value.available,
    lastPackCredits: last === null || last.amount <= 0 ? null : last.amount,
  };
}
