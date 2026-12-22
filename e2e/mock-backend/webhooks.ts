import type { FeatureMock, FeatureMockCall, FeatureMockContext } from "./feature-mocks";
import type { Reply } from "./platform";
import type { MockUser } from "./users";

/**
 * Phase 4 (spec 130), the webhooks in the mock backend (backend module `webhooks`). Each place keeps its own
 * destinations: a company (`org:<id>`), a person without companies (`user:<email>`) or the platform (`platform`, only the
 * super admin, `?space=platform`). A destination of another place answers 404, as the backend does, so nothing of one
 * company reaches another one. A test is `pending` when it is sent and ends the first time it is asked.
 *
 * `POST /__webhooks` turns it on (off by default) and may set `plan` ("not_in_plan"), how a test ends (`answer`:
 * "succeeded" or "failed") and `destinations` to start with. Test-only.
 */

const envelope = (status: number, message: string, data: unknown, extra = {}) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info: status === 200 ? "Success" : "INTERNAL-ONLY webhooks",
  ...extra,
});
const ok = (data: unknown, extra = {}): Reply => ({
  status: 200,
  body: envelope(200, "Success", data, extra),
});
const refuse = (status: number, message: string, reason: string | null = null): Reply => ({
  status,
  body: envelope(status, message, reason === null ? null : { reason }),
});

const MANAGE = "webhook.manage";
const MAX_ENDPOINTS = 3;
const PAUSE_AFTER = 20;
const MANAGERS = ["owner", "admin"];

const GROUPS = [
  { key: "payments", name: "Payments" },
  { key: "team", name: "Team" },
  { key: "ai", name: "AI and schedules" },
];
const EVENTS = [
  {
    name: "payment.succeeded",
    group: "payments",
    title: "A payment was made",
    description:
      "A plan, a renewal, credits or a one-time purchase was paid. A company only gets its own payments.",
    companiesOnly: false,
  },
  {
    name: "payment.failed",
    group: "payments",
    title: "A payment failed",
    description: "A charge did not go through, for example a card was declined.",
    companiesOnly: false,
  },
  {
    name: "organization.member_added",
    group: "team",
    title: "Someone joined the team",
    description: "A person became a member of the company, by an invitation or added by an admin.",
    companiesOnly: true,
  },
  {
    name: "ai_run.finished",
    group: "ai",
    title: "An AI task ended",
    description: "An AI task finished, failed, or was stopped. It says how it ended.",
    companiesOnly: false,
  },
];

type State = "working" | "failing" | "paused" | "paused_by_itself";
interface Destination {
  id: number;
  space: string;
  url: string;
  description: string | null;
  events: string[];
  is_active: boolean;
  off_reason: "failures" | null;
  consecutive_failures: number;
  failing_since: string | null;
  secret: string;
  created_date: string;
  /** It was there before the test began, and something arrived already. */
  used: boolean;
}
interface Delivery {
  id: number;
  endpointId: number;
  event: string;
  event_id: string;
  status: "pending" | "succeeded" | "failed" | "retrying" | "canceled";
  reason: string | null;
  attempts: number;
  response_code: number | null;
  duration_ms: number | null;
  response_body: string | null;
  payload: unknown;
  created_date: string;
  delivered_at: string | null;
}

const CREATED = "2026-12-01T10:00:00.000Z";
const FAILING_SINCE = "2026-12-02T10:00:00.000Z";

const isSuperAdmin = (user: MockUser) => user.role.system_key === "super_admin";

/**
 * Who manages the destinations where the person is now (`webhook.manage`): owners and admins of the company entered;
 * without companies, the roles admin and owner, as the backend gives it by default.
 */
function manages(user: MockUser, organizationId: string | null): boolean {
  if (isSuperAdmin(user)) return true;
  if (user.tenancy === "single") return MANAGERS.includes(user.role.system_key ?? "");
  const membership = user.organizations.find((one) => one.id === organizationId);
  return membership !== undefined && MANAGERS.includes(membership.role);
}

const stateOf = (destination: Destination): State =>
  !destination.is_active
    ? destination.off_reason === "failures"
      ? "paused_by_itself"
      : "paused"
    : destination.consecutive_failures > 0
      ? "failing"
      : "working";

/** How the newest delivery of a destination went, as the backend tells it. */
const lastOf = (deliveries: readonly Delivery[], destination: Destination) => {
  const last = deliveries.filter((delivery) => delivery.endpointId === destination.id).at(-1);
  return last === undefined
    ? destination.used
      ? { arrived: true, is_test: false, date: CREATED }
      : null
    : {
        arrived: last.status === "succeeded",
        is_test: last.event === "webhook.ping",
        date: last.created_date,
      };
};

const wireOf = (deliveries: readonly Delivery[], destination: Destination) => ({
  id: destination.id,
  url: destination.url,
  description: destination.description,
  events: destination.events,
  is_active: destination.is_active,
  state: stateOf(destination),
  consecutive_failures: destination.consecutive_failures,
  failing_since: destination.failing_since,
  last_delivery: lastOf(deliveries, destination),
  created_date: destination.created_date,
});
const deliveryWire = (delivery: Delivery) => ({
  id: delivery.id,
  event: delivery.event,
  event_id: delivery.event_id,
  status: delivery.status,
  reason: delivery.reason,
  attempts: delivery.attempts,
  response_code: delivery.response_code,
  duration_ms: delivery.duration_ms,
  response_body: delivery.response_body,
  payload: delivery.payload,
  created_date: delivery.created_date,
  delivered_at: delivery.delivered_at,
});

export function createWebhooksMock(): FeatureMock {
  let on = false;
  let plan: "on" | "not_in_plan" = "on";
  let answer: "succeeded" | "failed" = "succeeded";
  let destinations: Destination[] = [];
  let deliveries: Delivery[] = [];
  let nextId = 1;
  let nextDelivery = 1;

  const reset = () => {
    on = false;
    plan = "on";
    answer = "succeeded";
    destinations = [];
    deliveries = [];
    nextId = 1;
    nextDelivery = 1;
  };

  const add = (
    space: string,
    body: { url?: string; description?: string | null; events?: string[]; state?: State },
  ): Destination => {
    const state = body.state ?? "working";
    const id = nextId++;
    const destination: Destination = {
      id,
      space,
      url: body.url ?? "https://hooks.example.com/catch/1",
      description: body.description ?? null,
      events: body.events ?? ["*"],
      is_active: state === "working" || state === "failing",
      off_reason: state === "paused_by_itself" ? "failures" : null,
      consecutive_failures:
        state === "failing" ? 3 : state === "paused_by_itself" ? PAUSE_AFTER : 0,
      failing_since: state === "failing" || state === "paused_by_itself" ? FAILING_SINCE : null,
      secret: `whsec_mock_${String(id)}`,
      created_date: CREATED,
      used: true,
    };
    destinations.push(destination);
    // A destination that fails has a delivery that did not arrive, so "Send again" has something to send
    if (state === "failing" || state === "paused_by_itself") {
      const deliveryId = nextDelivery++;
      deliveries.push({
        id: deliveryId,
        endpointId: id,
        event: "payment.succeeded",
        event_id: `evt_mock_${String(deliveryId)}`,
        status: "failed",
        reason: "answered_error",
        attempts: 6,
        response_code: 500,
        duration_ms: 120,
        response_body: "Internal Server Error",
        payload: { paymentId: 1, amount: 2900, currency: "USD" },
        created_date: FAILING_SINCE,
        delivered_at: null,
      });
    }
    return destination;
  };

  const setup = (body: Record<string, unknown>) => {
    on = body.on !== false;
    if (body.plan === "not_in_plan" || body.plan === "on") plan = body.plan;
    if (body.answer === "succeeded" || body.answer === "failed") answer = body.answer;
    if (Array.isArray(body.destinations))
      for (const raw of body.destinations as Record<string, unknown>[]) {
        const space =
          raw.platform === true
            ? "platform"
            : typeof raw.organization === "string"
              ? `org:${raw.organization}`
              : `user:${String(raw.owner)}`;
        add(space, {
          url: typeof raw.url === "string" ? raw.url : undefined,
          description: typeof raw.description === "string" ? raw.description : null,
          events: Array.isArray(raw.events) ? (raw.events as string[]) : undefined,
          state: typeof raw.state === "string" ? (raw.state as State) : undefined,
        });
      }
    return { ok: true };
  };

  /** The place of the call, or a refusal: the platform only for the super admin, a company only when one is entered. */
  const spaceOf = (call: FeatureMockCall, context: FeatureMockContext): string | Reply => {
    if (call.query.get("space") === "platform")
      return isSuperAdmin(context.user)
        ? "platform"
        : refuse(403, "Only the super admin manages the destinations of the platform");
    if (!manages(context.user, context.organizationId))
      return refuse(403, "You cannot manage the webhooks here");
    if (context.user.tenancy === "multi")
      return context.organizationId === null
        ? refuse(403, "Enter a company first")
        : `org:${context.organizationId}`;
    return `user:${context.user.email}`;
  };

  const eventsFor = (user: MockUser) =>
    EVENTS.filter((event) => user.tenancy === "multi" || !event.companiesOnly).map((event) => ({
      name: event.name,
      group: event.group,
      title: event.title,
      description: event.description,
      example: { id: 1, organizationId: 1 },
    }));

  const badUrl = (url: unknown): boolean =>
    typeof url !== "string" ||
    !/^https?:\/\/[^\s/]+/.test(url) ||
    /localhost|127\.0\.0\.1|\/\/10\./.test(url);

  const route = (call: FeatureMockCall, context: FeatureMockContext): Reply | null => {
    if (!on || !call.path.startsWith("/webhooks/")) return null;
    const space = spaceOf(call, context);
    if (typeof space !== "string") return space;
    const mine = destinations.filter((one) => one.space === space);
    const { method, path, body } = call;

    if (method === "GET" && path === "/webhooks/events") {
      const events = eventsFor(context.user);
      return ok({
        space:
          space === "platform"
            ? "platform"
            : space.startsWith("org:")
              ? "organization"
              : "personal",
        state: plan,
        limits: {
          max_endpoints: MAX_ENDPOINTS,
          used: mine.length,
          pause_after_failures: PAUSE_AFTER,
          max_attempts: 6,
        },
        groups: GROUPS.filter((group) => events.some((event) => event.group === group.key)),
        events,
      });
    }
    if (method === "GET" && path === "/webhooks/endpoints")
      return ok(
        mine.map((one) => wireOf(deliveries, one)),
        {
          pagination: { page: 1, size: 100, total: mine.length, total_pages: 1 },
        },
      );
    if (method === "POST" && path === "/webhooks/endpoints") {
      if (plan === "not_in_plan") return refuse(403, "Webhooks are not in the plan", "not_in_plan");
      if (mine.length >= MAX_ENDPOINTS) return refuse(409, "Limit reached", "limit_reached");
      if (badUrl(body.url)) return refuse(422, "Invalid address", "invalid_url");
      const events = Array.isArray(body.events) ? (body.events as string[]) : [];
      if (events.length === 0) return refuse(422, "Choose an event", "invalid_events");
      const destination = add(space, {
        url: String(body.url),
        description: typeof body.description === "string" ? body.description : null,
        events,
      });
      destination.used = false;
      return ok({ ...wireOf(deliveries, destination), secret: destination.secret });
    }

    const one = /^\/webhooks\/endpoints\/([^/]+)(?:\/(ping|rotate_secret|deliveries))?$/.exec(path);
    if (one !== null) {
      // Another place's destination does not exist here
      const destination = mine.find((item) => String(item.id) === one[1]);
      if (destination === undefined) return refuse(404, "Destination not found");
      const action = one[2];
      if (method === "PUT" && action === undefined) {
        if (body.url !== undefined && badUrl(body.url))
          return refuse(422, "Invalid address", "invalid_url");
        if (typeof body.url === "string") destination.url = body.url;
        if (Array.isArray(body.events)) destination.events = body.events as string[];
        if (body.description !== undefined)
          destination.description = typeof body.description === "string" ? body.description : null;
        if (typeof body.is_active === "boolean") {
          destination.is_active = body.is_active;
          // Resuming starts the count again, as the backend does
          if (body.is_active) {
            destination.off_reason = null;
            destination.consecutive_failures = 0;
            destination.failing_since = null;
          }
        }
        return ok(wireOf(deliveries, destination));
      }
      if (method === "DELETE" && action === undefined) {
        destinations = destinations.filter((item) => item !== destination);
        deliveries = deliveries.filter((item) => item.endpointId !== destination.id);
        return ok(null);
      }
      if (method === "POST" && action === "rotate_secret") {
        destination.secret = `whsec_mock_new_${String(destination.id)}`;
        return ok({ secret: destination.secret });
      }
      if (method === "POST" && action === "ping") {
        if (plan === "not_in_plan")
          return refuse(403, "Webhooks are not in the plan", "not_in_plan");
        if (!destination.is_active) return refuse(409, "The destination is paused", "paused");
        const id = nextDelivery++;
        const delivery: Delivery = {
          id,
          endpointId: destination.id,
          event: "webhook.ping",
          event_id: `evt_ping_${String(id)}`,
          status: "pending",
          reason: null,
          attempts: 0,
          response_code: null,
          duration_ms: null,
          response_body: null,
          payload: { message: "A test from the app" },
          created_date: "2026-12-03T10:00:00.000Z",
          delivered_at: null,
        };
        deliveries.push(delivery);
        return ok(deliveryWire(delivery));
      }
      if (method === "GET" && action === "deliveries") {
        const list = deliveries
          .filter((item) => item.endpointId === destination.id)
          .sort((a, b) => b.id - a.id);
        return ok(list.map(deliveryWire), {
          pagination: { page: 1, size: 30, total: list.length, total_pages: 1 },
        });
      }
      return null;
    }

    const asked = /^\/webhooks\/deliveries\/([^/]+)(\/redeliver)?$/.exec(path);
    if (asked !== null) {
      const found = deliveries.find(
        (item) => String(item.id) === asked[1] && mine.some((own) => own.id === item.endpointId),
      );
      if (found === undefined) return refuse(404, "Delivery not found");
      if (method === "GET" && asked[2] === undefined) {
        // The queue tried it: a test ends the first time it is asked
        if (found.status === "pending") {
          const failed = answer === "failed";
          found.attempts = 1;
          found.status = answer;
          found.reason = failed ? "answered_error" : null;
          found.response_code = failed ? 500 : 200;
          found.duration_ms = 85;
          found.response_body = failed ? "Internal Server Error" : "OK";
          found.delivered_at = failed ? null : "2026-12-03T10:00:01.000Z";
        }
        return ok(deliveryWire(found));
      }
      if (method === "POST" && asked[2] !== undefined) {
        const owner = mine.find((item) => item.id === found.endpointId);
        if (owner?.is_active !== true) return refuse(409, "The destination is paused", "paused");
        const id = nextDelivery++;
        const again: Delivery = {
          ...found,
          id,
          event_id: found.event_id,
          status: "pending",
          reason: null,
          attempts: 0,
          response_code: null,
          duration_ms: null,
          response_body: null,
          created_date: "2026-12-03T11:00:00.000Z",
          delivered_at: null,
        };
        deliveries.push(again);
        return ok(deliveryWire(again));
      }
    }
    return null;
  };

  return {
    control: "webhooks",
    setup,
    reset,
    modules: () => (on ? ["webhooks"] : []),
    permissions: (user, organizationId) =>
      on && manages(user, organizationId) ? [{ key: MANAGE, scope: "all" }] : [],
    route,
  };
}
