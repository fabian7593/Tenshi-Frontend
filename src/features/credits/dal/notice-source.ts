import "server-only";
import type { SessionData } from "@/lib/session/payload";
import { getMyCredits } from "./wallet";

/**
 * What the notices read from the credits (`GET /me/credits`): how many are left and whether they are few. `null`: the wallet
 * could not be read (a notice never blocks a page), or an agency pays the credits of this space and there is nothing to do here.
 */
export interface CreditsNoticeSource {
  available: number;
  total: number;
  low: boolean;
}

export async function loadCreditsNoticeSource(
  session: SessionData,
): Promise<CreditsNoticeSource | null> {
  const wallet = await getMyCredits(session);
  if (!wallet.ok || wallet.value.paidByAgency !== null) return null;
  const { available, total, low } = wallet.value;
  return { available, total, low };
}
