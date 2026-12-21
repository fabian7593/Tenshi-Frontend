"use server";

import { z } from "zod";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import type { SessionData } from "@/lib/session/payload";
import { requireContext } from "@/features/auth/server";
import { mayManageWebhooks } from "../access";
import {
  createDestination,
  deleteDestination,
  getDeliveries,
  getDelivery,
  rotateSecret,
  sendAgain,
  sendTest,
  updateDestination,
} from "../dal/webhooks";
import { MAX_DESCRIPTION, MAX_URL, type DeliveryView, type DestinationView } from "../rules";

/** What an action answers: its value, or why not. */
export type Answer<T = null> = { ok: true; value: T } | { ok?: false; view: ErrorView };

const FORBIDDEN = { view: { kind: "forbidden" } } as const;
const INVALID = { view: { kind: "refused" } } as const;

const eventName = z.string().min(1).max(100);
const bodySchema = z
  .object({
    url: z.string().trim().min(1).max(MAX_URL),
    events: z.array(eventName).min(1).max(100),
    description: z.string().trim().max(MAX_DESCRIPTION).nullable(),
    is_active: z.boolean(),
  })
  .partial()
  .strict();
const idOf = (id: unknown): number | null =>
  typeof id === "number" && Number.isSafeInteger(id) && id > 0 ? id : null;

type Failure = Parameters<typeof errorViewOf>[0];

/**
 * Runs [work] with the session of who manages these webhooks. [platform]: the page of the platform; the backend checks
 * again that only the super admin asks for it, and answers 404 to a destination of another space.
 */
async function asManager<T>(
  platform: unknown,
  work: (
    session: SessionData,
    platform: boolean,
  ) => Promise<{ ok: true; value: T } | { ok: false; error: Failure }>,
): Promise<Answer<T>> {
  const { session, context } = await requireContext();
  const onPlatform = platform === true;
  if (!mayManageWebhooks(context, onPlatform)) return FORBIDDEN;
  const result = await work(session, onPlatform);
  return result.ok ? { ok: true, value: result.value } : { view: errorViewOf(result.error) };
}

/** A new destination: it answers with its secret, shown only this once. */
export async function createDestinationAction(
  platform: unknown,
  body: unknown,
): Promise<Answer<{ destination: DestinationView; secret: string }>> {
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success || parsed.data.url === undefined || parsed.data.events === undefined)
    return INVALID;
  const { url, events, description } = parsed.data;
  return asManager(platform, (session, onPlatform) =>
    createDestination(session, onPlatform, {
      url,
      events,
      ...(description === undefined || description === null || description === ""
        ? {}
        : { description }),
    }),
  );
}

/** Changes a destination: its address, events or name, or pauses (`is_active: false`) and resumes it. */
export async function updateDestinationAction(
  platform: unknown,
  id: unknown,
  body: unknown,
): Promise<Answer<DestinationView>> {
  const which = idOf(id);
  const parsed = bodySchema.safeParse(body);
  if (which === null || !parsed.success) return INVALID;
  return asManager(platform, (session, onPlatform) =>
    updateDestination(session, onPlatform, which, parsed.data),
  );
}

export async function deleteDestinationAction(platform: unknown, id: unknown): Promise<Answer> {
  const which = idOf(id);
  if (which === null) return INVALID;
  return asManager(platform, (session, onPlatform) =>
    deleteDestination(session, onPlatform, which),
  );
}

/** A new secret; the old one stops working at once. */
export async function rotateSecretAction(platform: unknown, id: unknown): Promise<Answer<string>> {
  const which = idOf(id);
  if (which === null) return INVALID;
  return asManager(platform, (session, onPlatform) => rotateSecret(session, onPlatform, which));
}

/** "Send a test": its delivery, which the screen follows until it ends. */
export async function sendTestAction(
  platform: unknown,
  id: unknown,
): Promise<Answer<DeliveryView>> {
  const which = idOf(id);
  if (which === null) return INVALID;
  return asManager(platform, (session, onPlatform) => sendTest(session, onPlatform, which));
}

export async function deliveryAction(
  platform: unknown,
  id: unknown,
): Promise<Answer<DeliveryView>> {
  const which = idOf(id);
  if (which === null) return INVALID;
  return asManager(platform, (session, onPlatform) => getDelivery(session, onPlatform, which));
}

export async function deliveriesAction(
  platform: unknown,
  id: unknown,
): Promise<Answer<DeliveryView[]>> {
  const which = idOf(id);
  if (which === null) return INVALID;
  return asManager(platform, (session, onPlatform) => getDeliveries(session, onPlatform, which));
}

/** "Send again": the same event, with the same id, so the receiver can skip it if it already had it. */
export async function sendAgainAction(
  platform: unknown,
  id: unknown,
): Promise<Answer<DeliveryView>> {
  const which = idOf(id);
  if (which === null) return INVALID;
  return asManager(platform, (session, onPlatform) => sendAgain(session, onPlatform, which));
}
