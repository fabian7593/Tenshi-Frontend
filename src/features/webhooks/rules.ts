/**
 * Phase 4, webhooks (spec 130, d8 to d12): what the screens know about a destination, its deliveries and the catalog of
 * events. Pure module: the server reads the backend into these shapes, the browser shows them.
 */

/** Whose destinations a page shows: a company, the platform (the super admin), or a person without companies. */
export const SPACES = ["organization", "platform", "personal"] as const;
export type WebhookSpace = (typeof SPACES)[number];

/** `not_in_plan`: the module exists but the plan of the company does not include it ("Change plan"). */
export type WebhooksState = "on" | "not_in_plan";

export const DESTINATION_STATES = ["working", "failing", "paused", "paused_by_itself"] as const;
export type DestinationState = (typeof DESTINATION_STATES)[number];

export const DELIVERY_STATUSES = [
  "pending",
  "retrying",
  "succeeded",
  "failed",
  "canceled",
] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

/** Why a delivery did not arrive, as the backend codes it; the screen says each one in words. */
export const DELIVERY_REASONS = [
  "answered_error",
  "blocked",
  "timeout",
  "not_found",
  "refused",
  "unreachable",
  "canceled",
] as const;
export type DeliveryReason = (typeof DELIVERY_REASONS)[number];

/** What went wrong with a delivery, as the screen explains it: what happened and what to do about it. */
export const PROBLEMS = [
  "missing",
  "denied",
  "page",
  "moved",
  "busy",
  "rejected",
  "broken",
  "blocked",
  "timeout",
  "not_found",
  "refused",
  "unreachable",
  "canceled",
  "unknown",
] as const;
export type Problem = (typeof PROBLEMS)[number];

/** The code of the answer of the other tool, as a problem somebody can solve. */
function problemOfCode(code: number): Problem {
  if (code >= 500) return "broken";
  if (code >= 300 && code < 400) return "moved";
  if (code === 404 || code === 410) return "missing";
  if (code === 401 || code === 403) return "denied";
  if (code === 405) return "page";
  return code === 429 ? "busy" : "rejected";
}

export function problemOf(delivery: Pick<DeliveryView, "reason" | "responseCode">): Problem {
  if (delivery.reason === "answered_error")
    return delivery.responseCode === null ? "broken" : problemOfCode(delivery.responseCode);
  return delivery.reason ?? "unknown";
}

/** The address itself is what has to change (the other tool may be fine). */
export const isAddressProblem = (problem: Problem): boolean =>
  ["missing", "denied", "page", "moved", "blocked", "not_found", "unreachable"].includes(problem);

/** The event of a test ("Send a test"). */
export const TEST_EVENT = "webhook.ping";
/** Every event, also the ones added later. */
export const ALL_EVENTS = "*";
export const MAX_DESCRIPTION = 250;
export const MAX_URL = 2048;

export interface CatalogGroup {
  key: string;
  name: string;
}

export interface CatalogEvent {
  name: string;
  group: string;
  title: string;
  description: string;
  /** What the destination receives, as JSON text (shown only under "Technical details"). */
  example: string;
}

export interface DestinationView {
  id: number;
  url: string;
  description: string | null;
  events: readonly string[];
  active: boolean;
  state: DestinationState;
  failures: number;
  failingSince: string | null;
  /** The newest delivery, a test included; `null` when nothing was sent lately. */
  last: { arrived: boolean } | null;
  createdAt: string;
}

/** What the card says of a destination. "It works" only when the newest delivery arrived: never of one nobody tested. */
export type DestinationHealth = DestinationState | "untested" | "last_failed";
export function healthOf(destination: Pick<DestinationView, "state" | "last">): DestinationHealth {
  if (destination.state !== "working") return destination.state;
  if (destination.last === null) return "untested";
  return destination.last.arrived ? "working" : "last_failed";
}

export interface DeliveryView {
  id: number;
  event: string;
  status: DeliveryStatus;
  reason: DeliveryReason | null;
  attempts: number;
  responseCode: number | null;
  durationMs: number | null;
  eventId: string;
  payload: string;
  responseBody: string | null;
  createdAt: string;
  deliveredAt: string | null;
}

export interface WebhooksView {
  space: WebhookSpace;
  state: WebhooksState;
  limits: { max: number; used: number; pauseAfter: number; maxAttempts: number };
  groups: readonly CatalogGroup[];
  events: readonly CatalogEvent[];
  destinations: readonly DestinationView[];
}

/** What a destination is called on the screen: its description, or the site of its address. */
export function destinationName(destination: Pick<DestinationView, "description" | "url">): string {
  const description = destination.description?.trim() ?? "";
  return description === "" ? hostOf(destination.url) : description;
}

/** The site of an address (`hooks.zapier.com`), or the address itself when it cannot be read. */
export function hostOf(url: string): string {
  try {
    return new URL(url).host || url;
  } catch {
    return url;
  }
}

/** What is wrong with an address before it is sent, or `null` when it looks right (the backend checks the rest). */
export function urlProblem(url: string): "empty" | "invalid" | "too_long" | null {
  const value = url.trim();
  if (value === "") return "empty";
  if (value.length > MAX_URL) return "too_long";
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? null : "invalid";
  } catch {
    return "invalid";
  }
}

/** The events of the catalog in their groups, in the order of the groups; a group without events is left out. */
export function eventsByGroup(
  groups: readonly CatalogGroup[],
  events: readonly CatalogEvent[],
): { group: CatalogGroup; events: CatalogEvent[] }[] {
  const known = new Set(groups.map((group) => group.key));
  const other = events.filter((event) => !known.has(event.group));
  const listed = groups
    .map((group) => ({ group, events: events.filter((event) => event.group === group.key) }))
    .filter((item) => item.events.length > 0);
  return other.length === 0
    ? listed
    : [...listed, { group: { key: "other", name: "" }, events: other }];
}

/** The events a destination asks for, with "all" written out as every event of the catalog. */
export function chosenEvents(
  events: readonly string[],
  catalog: readonly CatalogEvent[],
): { all: boolean; names: string[] } {
  if (events.includes(ALL_EVENTS)) return { all: true, names: catalog.map((event) => event.name) };
  return { all: false, names: [...events] };
}

/** A delivery is over: it arrived, gave up, or was canceled. */
export const isFinished = (delivery: Pick<DeliveryView, "status">): boolean =>
  delivery.status === "succeeded" || delivery.status === "failed" || delivery.status === "canceled";

/** A delivery that did not arrive and may be sent again (not while its destination is paused). */
export const maySendAgain = (
  delivery: Pick<DeliveryView, "status">,
  destination: Pick<DestinationView, "active">,
): boolean =>
  destination.active && (delivery.status === "failed" || delivery.status === "canceled");

/** JSON text for "Technical details", indented; text that is not JSON stays as it is. */
export function prettyJson(value: unknown): string {
  if (typeof value === "string") {
    try {
      return JSON.stringify(JSON.parse(value), null, 2);
    } catch {
      return value;
    }
  }
  return JSON.stringify(value ?? null, null, 2);
}
