import "server-only";
import { z } from "zod";
import { listEnvelope, ok, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import { languageHeader } from "@/lib/i18n/backend-language";
import type { SessionData } from "@/lib/session/payload";
import { methodBody, pay, type Method, type PaymentAnswer } from "./payments";

/**
 * `POST /me/credits/packs/{id}/purchase`: buys a pack of credits through the same payment methods. The answer is the
 * payment and what to do next, as a plan purchase; the credits arrive only when the payment is `succeeded` (the backend
 * adds them then), never before.
 */
export async function buyPack(
  session: SessionData,
  input: { packId: number; method: Method },
  idempotencyKey: string,
): Promise<Result<PaymentAnswer, ApiError>> {
  const path = `/me/credits/packs/${String(input.packId)}/purchase`;
  return pay(session, path, methodBody(input.method), idempotencyKey);
}

/**
 * The pack a checkout of credits points at: read from the packs on sale (`GET /me/credits/packs`), so the name, the price and
 * the credits on the order are the backend's. `null`: no such pack on sale (the screen goes back to the credits page).
 */
const packWire = z.object({
  id: z.number().int(),
  name: z.string(),
  credits: z.number().int(),
  price: z.number().int(),
  currency: z.string(),
  is_active: z.boolean(),
});

export async function findPackOnSale(
  session: SessionData,
  id: number,
): Promise<
  Result<{ name: string; credits: number; price: number; currency: string } | null, ApiError>
> {
  const result = await tenshi().request({
    path: "/me/credits/packs",
    accessToken: session.at,
    headers: await languageHeader(),
    schema: listEnvelope(packWire),
  });
  if (!result.ok) return result;
  const pack = result.value.data.find((item) => item.id === id && item.is_active);
  return ok(
    pack === undefined
      ? null
      : { name: pack.name, credits: pack.credits, price: pack.price, currency: pack.currency },
  );
}
