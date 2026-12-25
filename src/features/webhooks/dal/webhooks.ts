import "server-only";
import { z } from "zod";
import { languageHeader } from "@/lib/i18n/backend-language";
import { envelope, listEnvelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import {
  DELIVERY_REASONS,
  DELIVERY_STATUSES,
  DESTINATION_STATES,
  SPACES,
  prettyJson,
  type DeliveryView,
  type DestinationView,
  type WebhooksView,
} from "../rules";

/**
 * Webhooks (backend phase 4, module `webhooks`). The backend decides whose destinations they are from who asks: the
 * company entered, the person without companies, or the platform (`?space=platform`, only the super admin). A
 * destination of another space answers 404, so nothing of one company reaches another one.
 */

/** The most destinations one page lists (the limit per company is 10 by default). */
const PAGE_SIZE = 100;
const DELIVERIES_SIZE = 30;

const catalogWire = z.object({
  space: z.enum(SPACES),
  state: z.enum(["on", "not_in_plan"]).catch("on"),
  limits: z.object({
    max_endpoints: z.number(),
    used: z.number(),
    pause_after_failures: z.number(),
    max_attempts: z.number(),
  }),
  groups: z.array(z.object({ key: z.string(), name: z.string() })),
  events: z.array(
    z.object({
      name: z.string(),
      group: z.string(),
      title: z.string(),
      description: z.string(),
      example: z.unknown(),
    }),
  ),
});

const endpointWire = z.object({
  id: z.number(),
  url: z.string(),
  description: z.string().nullish(),
  events: z.array(z.string()),
  is_active: z.boolean(),
  state: z.enum(DESTINATION_STATES).catch("working"),
  consecutive_failures: z.number().nullish(),
  failing_since: z.string().nullish(),
  last_delivery: z.object({ arrived: z.boolean() }).nullish(),
  created_date: z.string(),
});

const deliveryWire = z.object({
  id: z.number(),
  event: z.string(),
  event_id: z.string(),
  status: z.enum(DELIVERY_STATUSES),
  reason: z.enum(DELIVERY_REASONS).nullish().catch(null),
  attempts: z.number(),
  response_code: z.number().nullish(),
  duration_ms: z.number().nullish(),
  response_body: z.string().nullish(),
  payload: z.unknown(),
  created_date: z.string(),
  delivered_at: z.string().nullish(),
});

const destinationOf = (wire: z.infer<typeof endpointWire>): DestinationView => ({
  id: wire.id,
  url: wire.url,
  description: wire.description ?? null,
  events: wire.events,
  active: wire.is_active,
  state: wire.state,
  failures: wire.consecutive_failures ?? 0,
  failingSince: wire.failing_since ?? null,
  last: wire.last_delivery ?? null,
  createdAt: wire.created_date,
});

const deliveryOf = (wire: z.infer<typeof deliveryWire>): DeliveryView => ({
  id: wire.id,
  event: wire.event,
  status: wire.status,
  reason: wire.reason ?? null,
  attempts: wire.attempts,
  responseCode: wire.response_code ?? null,
  durationMs: wire.duration_ms ?? null,
  eventId: wire.event_id,
  payload: prettyJson(wire.payload),
  responseBody: wire.response_body ?? null,
  createdAt: wire.created_date,
  deliveredAt: wire.delivered_at ?? null,
});

/** `?space=platform` for the page of the platform; nothing for the others (the backend picks the space). */
const spaceQuery = (platform: boolean) => (platform ? { space: "platform" } : {});
const endpointPath = (id: number) => `/webhooks/endpoints/${encodeURIComponent(String(id))}`;

/** `GET /webhooks/events` (the names of the events in the language of the page) and `GET /webhooks/endpoints`: what the page shows. */
export async function getWebhooks(
  session: SessionData,
  platform: boolean,
): Promise<Result<WebhooksView, ApiError>> {
  const [catalog, list] = await Promise.all([
    tenshi().request({
      path: "/webhooks/events",
      query: spaceQuery(platform),
      accessToken: session.at,
      headers: await languageHeader(),
      schema: envelope(catalogWire),
    }),
    tenshi().request({
      path: "/webhooks/endpoints",
      query: { ...spaceQuery(platform), page: 1, size: PAGE_SIZE },
      accessToken: session.at,
      schema: listEnvelope(endpointWire),
    }),
  ]);
  if (!catalog.ok) return catalog;
  if (!list.ok) return list;
  const wire = catalog.value.data;
  return ok({
    space: wire.space,
    state: wire.state,
    limits: {
      max: wire.limits.max_endpoints,
      used: wire.limits.used,
      pauseAfter: wire.limits.pause_after_failures,
      maxAttempts: wire.limits.max_attempts,
    },
    groups: wire.groups,
    events: wire.events.map((event) => ({
      name: event.name,
      group: event.group,
      title: event.title,
      description: event.description,
      example: prettyJson(event.example),
    })),
    destinations: list.value.data.map(destinationOf),
  });
}

export interface DestinationBody {
  url?: string;
  events?: string[];
  description?: string | null;
  is_active?: boolean;
}

/** `POST /webhooks/endpoints`: the new destination and its secret, which is never shown again. */
export async function createDestination(
  session: SessionData,
  platform: boolean,
  body: DestinationBody,
): Promise<Result<{ destination: DestinationView; secret: string }, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/webhooks/endpoints",
    query: spaceQuery(platform),
    accessToken: session.at,
    body,
    schema: envelope(endpointWire.extend({ secret: z.string() })),
  });
  if (!result.ok) return result;
  return ok({ destination: destinationOf(result.value.data), secret: result.value.data.secret });
}

/** `PUT /webhooks/endpoints/:id`: change it, pause it (`is_active: false`) or resume it. */
export async function updateDestination(
  session: SessionData,
  platform: boolean,
  id: number,
  body: DestinationBody,
): Promise<Result<DestinationView, ApiError>> {
  const result = await tenshi().request({
    method: "PUT",
    path: endpointPath(id),
    query: spaceQuery(platform),
    accessToken: session.at,
    body,
    schema: envelope(endpointWire),
  });
  return result.ok ? ok(destinationOf(result.value.data)) : result;
}

/** `DELETE /webhooks/endpoints/:id`, with its deliveries. */
export async function deleteDestination(
  session: SessionData,
  platform: boolean,
  id: number,
): Promise<Result<null, ApiError>> {
  const result = await tenshi().request({
    method: "DELETE",
    path: endpointPath(id),
    query: spaceQuery(platform),
    accessToken: session.at,
  });
  return result.ok ? ok(null) : result;
}

/** `POST /webhooks/endpoints/:id/rotate_secret`: the new secret (the old one stops working at once). */
export async function rotateSecret(
  session: SessionData,
  platform: boolean,
  id: number,
): Promise<Result<string, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: `${endpointPath(id)}/rotate_secret`,
    query: spaceQuery(platform),
    accessToken: session.at,
    schema: envelope(z.object({ secret: z.string() })),
  });
  return result.ok ? ok(result.value.data.secret) : result;
}

/** `POST /webhooks/endpoints/:id/ping`: a test, tried once; its delivery is followed until it ends. */
export async function sendTest(
  session: SessionData,
  platform: boolean,
  id: number,
): Promise<Result<DeliveryView, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: `${endpointPath(id)}/ping`,
    query: spaceQuery(platform),
    accessToken: session.at,
    schema: envelope(deliveryWire),
  });
  return result.ok ? ok(deliveryOf(result.value.data)) : result;
}

/** `GET /webhooks/endpoints/:id/deliveries`: the newest first. */
export async function getDeliveries(
  session: SessionData,
  platform: boolean,
  id: number,
): Promise<Result<DeliveryView[], ApiError>> {
  const result = await tenshi().request({
    path: `${endpointPath(id)}/deliveries`,
    query: { ...spaceQuery(platform), page: 1, size: DELIVERIES_SIZE },
    accessToken: session.at,
    schema: listEnvelope(deliveryWire),
  });
  return result.ok ? ok(result.value.data.map(deliveryOf)) : result;
}

/** `GET /webhooks/deliveries/:id`: one delivery, to follow a test. */
export async function getDelivery(
  session: SessionData,
  platform: boolean,
  id: number,
): Promise<Result<DeliveryView, ApiError>> {
  const result = await tenshi().request({
    path: `/webhooks/deliveries/${encodeURIComponent(String(id))}`,
    query: spaceQuery(platform),
    accessToken: session.at,
    schema: envelope(deliveryWire),
  });
  return result.ok ? ok(deliveryOf(result.value.data)) : result;
}

/** `POST /webhooks/deliveries/:id/redeliver`: the same event again (409 `paused` while the destination is paused). */
export async function sendAgain(
  session: SessionData,
  platform: boolean,
  id: number,
): Promise<Result<DeliveryView, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: `/webhooks/deliveries/${encodeURIComponent(String(id))}/redeliver`,
    query: spaceQuery(platform),
    accessToken: session.at,
    schema: envelope(deliveryWire),
  });
  return result.ok ? ok(deliveryOf(result.value.data)) : result;
}
