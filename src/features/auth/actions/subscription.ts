"use server";

import { setSubscription } from "../dal/account";
import { visitorIp } from "./session";

/** The public page of the link in a news email: unsubscribe or subscribe again. The token is the proof. */
export async function setSubscriptionAction(
  token: string,
  subscribe: boolean,
): Promise<{ ok: boolean; subscribed?: boolean }> {
  const result = await setSubscription(token, subscribe, await visitorIp());
  return result.ok ? { ok: true, subscribed: result.value } : { ok: false };
}
