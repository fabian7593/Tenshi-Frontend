import "server-only";
import { z } from "zod";
import {
  envelope,
  listEnvelope,
  ok,
  tenshi,
  type ApiError,
  type HttpMethod,
  type Output,
  type Result,
} from "@/lib/tenshi";
import { languageHeader } from "@/lib/i18n/backend-language";
import type { SessionData } from "@/lib/session/payload";
import type { SubscriptionRow, Target } from "../admin-rules";
import { subscriptionWire, toSubscriptionView } from "./subscription-wire";

/**
 * The calls of the platform to the subscriptions of everyone (`/subscriptions`, module SUBSCRIPTION). In a
 * multi-tenant app they are routes of the platform: the super admin reaches any company and anyone acting inside a
 * company gets 403. In a single-company app the same routes work on the users. Every change is audited by the backend.
 */

const name = z.string().nullish();

const rowWire = subscriptionWire.extend({
  organization_id: z.union([z.string(), z.number()]).nullish(),
  organization_name: name,
  plan_name: name,
  owner: z
    .object({
      id: z.union([z.string(), z.number()]),
      first_name: name,
      last_name: name,
      email: name,
    })
    .nullish(),
});

function toRow(wire: z.infer<typeof rowWire>): SubscriptionRow {
  const owner = wire.owner;
  const ownerName = [owner?.first_name, owner?.last_name].filter(Boolean).join(" ");
  return {
    ...toSubscriptionView(wire),
    planName: wire.plan_name ?? wire.plan_code,
    organizationId: wire.organization_id == null ? null : String(wire.organization_id),
    organizationName: wire.organization_name ?? null,
    ownerName: ownerName === "" ? null : ownerName,
    ownerEmail: owner?.email ?? null,
    userId: wire.user_id ?? null,
  };
}

async function call<S extends z.ZodType>(
  session: SessionData,
  method: HttpMethod,
  path: string,
  schema: S,
  options: { body?: unknown; query?: Record<string, string | number> } = {},
): Promise<Result<Output<S>, ApiError>> {
  // In the language of who reads: the backend names the plans in it
  const headers = await languageHeader();
  return tenshi().request({ method, path, accessToken: session.at, schema, headers, ...options });
}

/** `GET /subscriptions`: one page, searched and filtered by the backend (status, plan, company, text). */
export async function listSubscriptions(
  session: SessionData,
  query: Record<string, string | number>,
): Promise<Result<{ rows: SubscriptionRow[]; total: number }, ApiError>> {
  const result = await call(session, "GET", "/subscriptions", listEnvelope(rowWire), { query });
  if (!result.ok) return result;
  const rows = result.value.data.map(toRow);
  return ok({ rows, total: result.value.pagination?.total ?? rows.length });
}

/** The subscription of one company, or `null` when it is on the default plan (`GET /subscriptions?organization_id=`). */
export async function getCompanySubscription(
  session: SessionData,
  organizationId: string,
): Promise<Result<SubscriptionRow | null, ApiError>> {
  const result = await call(session, "GET", "/subscriptions", listEnvelope(rowWire), {
    query: { organization_id: organizationId, size: 1 },
  });
  if (!result.ok) return result;
  const first = result.value.data[0];
  return ok(first === undefined ? null : toRow(first));
}

/** What a gift sends: the plan and how long it lasts (with neither of the two, one period of the plan). */
export interface GiftInput {
  planCode: string;
  /** With no end: it renews by itself, free, until the platform ends it. */
  forever: boolean;
  /** ISO date-time of its last day, or `null`. Never together with `forever`. */
  periodEnd: string | null;
  /** How many people fit, on any plan; `null`: the limit of the plan applies. */
  seats: number | null;
}

/** `POST /subscriptions`: gives a plan with no payment to a company (multi-tenant) or a user (single). */
export async function giveSubscription(
  session: SessionData,
  target: Target,
  input: GiftInput,
): Promise<Result<SubscriptionRow, ApiError>> {
  const body: Record<string, string | number | boolean> = { plan_code: input.planCode };
  if (target.kind === "company") body.organization_id = target.id;
  else body.user_id = target.id;
  if (input.forever) body.forever = true;
  else if (input.periodEnd !== null) body.current_period_end = input.periodEnd;
  if (input.seats !== null) body.quantity = input.seats;
  const result = await call(session, "POST", "/subscriptions", envelope(rowWire), { body });
  return result.ok ? ok(toRow(result.value.data)) : result;
}

/** The fields of `PUT /subscriptions/{id}` the console changes. */
export interface SubscriptionChange {
  /** Only for a gift, as its seats: a paid subscription answers `409 paid_subscription`. */
  planCode?: string;
  /** `null` takes the seats of the gift away: the limit of the plan applies again. */
  seats?: number | null;
  periodEnd?: string;
  cancelAtPeriodEnd?: boolean;
  /** `canceled` or `expired` ends it now. */
  status?: "canceled" | "expired";
}

/** `PUT /subscriptions/{id}`: changes the plan and the seats of a gift, the end of the period, the cancel at the end, or ends it. */
export async function changeSubscription(
  session: SessionData,
  id: number,
  change: SubscriptionChange,
): Promise<Result<SubscriptionRow, ApiError>> {
  const body: Record<string, unknown> = {};
  if (change.planCode !== undefined) body.plan_code = change.planCode;
  if (change.seats !== undefined) body.quantity = change.seats;
  if (change.periodEnd !== undefined) body.current_period_end = change.periodEnd;
  if (change.cancelAtPeriodEnd !== undefined) body.cancel_at_period_end = change.cancelAtPeriodEnd;
  if (change.status !== undefined) body.status = change.status;
  const result = await call(session, "PUT", `/subscriptions/${String(id)}`, envelope(rowWire), {
    body,
  });
  return result.ok ? ok(toRow(result.value.data)) : result;
}

const companyWire = z.object({ id: z.union([z.string(), z.number()]), name: z.string() });
const userWire = z.object({
  id: z.union([z.string(), z.number()]),
  first_name: name,
  lastName: name,
  full_name: name,
  email: z.string(),
});

/** `GET /organization/get_all?q=`: the companies a gift can go to, a few at a time. */
export async function searchCompanies(
  session: SessionData,
  q: string,
): Promise<Result<Target[], ApiError>> {
  const result = await call(session, "GET", "/organization/get_all", listEnvelope(companyWire), {
    query: { q, size: 8, status: "active" },
  });
  if (!result.ok) return result;
  return ok(
    result.value.data.map((item) => ({ kind: "company", id: String(item.id), label: item.name })),
  );
}

/** `GET /User/get_all?q=`: the users a gift can go to in a single-company app. */
export async function searchUsers(
  session: SessionData,
  q: string,
): Promise<Result<Target[], ApiError>> {
  const result = await call(session, "GET", "/User/get_all", listEnvelope(userWire), {
    query: { q, size: 8 },
  });
  if (!result.ok) return result;
  return ok(
    result.value.data.map((item) => {
      const full = item.full_name ?? [item.first_name, item.lastName].filter(Boolean).join(" ");
      return {
        kind: "user",
        id: String(item.id),
        label: full === "" ? item.email : `${full} (${item.email})`,
      };
    }),
  );
}
