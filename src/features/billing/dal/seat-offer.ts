import "server-only";
import type { SessionContext } from "@/lib/session";
import type { SessionData } from "@/lib/session/payload";
import { canManageBilling } from "../access";
import { methodsOf } from "../provider-adapters";
import { oneMoreSeat, type SeatOfferView } from "../seat-rules";
import { loadPublicPlans } from "./plans";
import { getMySubscription, getSeatsQuote } from "./subscription";

/**
 * What one more seat costs, for the place where somebody does not fit (inviting, or bringing a person back): the seats
 * of the company and, only for who manages the billing, the quote of one more. `null` when the plan is not paid per
 * person (the way out is another plan) or the seats cannot be read.
 */
export async function loadSeatOffer(
  session: SessionData,
  context: SessionContext,
): Promise<SeatOfferView | null> {
  const canManage = canManageBilling(context);
  const [mine, catalog] = await Promise.all([getMySubscription(session), loadPublicPlans()]);
  if (!mine.ok || mine.value.seats?.perSeat !== true) return null;
  const use = mine.value.seats;
  const price = mine.value.subscription?.price ?? null;
  const payable = catalog.ok && methodsOf(catalog.value.providers, { savesCard: false }).length > 0;
  const buyable = canManage && price?.recurring === true;
  const quote = buyable ? await getSeatsQuote(session, oneMoreSeat(use)) : null;
  return { use, canManage, payable, price, quote: quote?.ok === true ? quote.value : null };
}
