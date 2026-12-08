"use server";

import { requireContext } from "@/features/auth/server";
import { hasWallet } from "../access";
import { getMyCredits } from "../dal/wallet";

/**
 * The balance of the chip of the top bar: the available credits, or `null` when the person has no wallet to show (the
 * module is off, no company is entered) or the backend cannot be read. The chip never blocks the page.
 */
export async function loadChipAction(): Promise<number | null> {
  const { session, context } = await requireContext();
  if (!hasWallet(context)) return null;
  const result = await getMyCredits(session);
  return result.ok ? result.value.available : null;
}
