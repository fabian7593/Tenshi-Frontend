import "server-only";
import { z } from "zod";
import { envelope, tenshi } from "@/lib/tenshi";
import type { OfferedProvider } from "@/lib/security/provider-sources";

/**
 * The payment providers the backend offers right now (`payment_providers` of `GET /plans`), for the proxy: it opens the
 * domains of a provider widget in the Content-Security-Policy of the checkout routes, and only when the backend offers
 * that provider. Kept in memory for a short time so a checkout does not ask twice; a failure gives an empty list (the
 * strict policy stays, and the checkout page itself says what it could not read).
 */

const TTL_MS = 30_000;
const wire = envelope(
  z.object({
    payment_providers: z.array(z.object({ name: z.string(), flows: z.array(z.string()) })),
  }),
);

let kept: { until: number; list: readonly OfferedProvider[] } | null = null;

export async function offeredProviders(): Promise<readonly OfferedProvider[]> {
  const now = Date.now();
  if (kept !== null && kept.until > now) return kept.list;
  const result = await tenshi().request({ path: "/plans", schema: wire, timeoutMs: 2_000 });
  if (!result.ok) return [];
  const list = result.value.data.payment_providers.map((provider) => ({
    name: provider.name,
    flows: provider.flows,
  }));
  kept = { until: now + TTL_MS, list };
  return list;
}

/** For tests. */
export function forgetOfferedProviders(): void {
  kept = null;
}
