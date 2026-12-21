"use server";

import { peekContext } from "@/features/auth/server";
import { hasWallet } from "../access";
import { getMyCredits } from "../dal/wallet";

/**
 * The balance of the chip of the top bar: the available credits, or `null` when the person has no wallet to show (the
 * module is off, no company is entered, an agency pays the credits of this space) or the backend cannot be read. The chip
 * never blocks the page.
 */
export async function loadChipAction(): Promise<number | null> {
  const access = await peekContext();
  if (access === null || !hasWallet(access.context)) return null;
  const result = await getMyCredits(access.session);
  return result.ok && result.value.paidByAgency === null ? result.value.available : null;
}
