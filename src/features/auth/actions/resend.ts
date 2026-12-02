"use server";

import { z } from "zod";
import { resendConfirmation } from "../dal/account";
import { visitorIp } from "./session";

export interface ResendState {
  /** The request went through (the page shows the same generic notice whatever the account). */
  sent?: boolean;
  error?: "tooManyRequests" | "unavailable";
}

/**
 * "Resend the confirmation email". The answer never says if the account exists: the notice is generic. Only a rate limit
 * or an outage is told apart.
 */
export async function resendConfirmationAction(email: string): Promise<ResendState> {
  const parsed = z.email().max(254).safeParse(email);
  if (!parsed.success) return { sent: true };
  const result = await resendConfirmation(parsed.data, await visitorIp());
  if (result.ok) return { sent: true };
  const error = result.error;
  if (error.kind === "http" && error.status === 429) return { error: "tooManyRequests" };
  if (error.kind === "http" && error.status >= 400 && error.status < 500) return { sent: true };
  return { error: "unavailable" };
}
