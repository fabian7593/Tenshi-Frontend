import "server-only";
import { z } from "zod";
import {
  envelope,
  listEnvelope,
  tenshi,
  type ApiError,
  type HttpMethod,
  type Output,
  type Result,
} from "@/lib/tenshi";
import type { SessionData, Tokens } from "@/lib/session/payload";
import { isCompanyStatus, type CompanyStatus } from "../console-rules";

/** The calls of the platform console of the companies (backend 2.1, platform console): read, suspend, reactivate and support visits. */

const text = z.string().nullish();

/** A company as `GET /organization/get_all` and `GET /organization/get` send it. */
const companyWire = z.object({
  id: z.union([z.string(), z.number()]),
  name: z.string(),
  status: z.string(),
  closing_at: text,
  suspended_at: text,
  suspended_reason: text,
  created_date: z.string(),
  members_count: z.number().nullish(),
  plan_code: text,
  plan_name: text,
  /** 2.1w: its agency pays for it: the plan is the one of the agency and it has no subscription of its own. */
  covered_by_agency: z.boolean().nullish(),
  subscription_status: text,
  /** 2.1p: the oldest active owner (null: none, like a client space its agency still owns) and how many it has. */
  owner: z.object({ id: z.string(), name: z.string(), email: z.string() }).nullish().catch(null),
  owners_count: z.number().nullish(),
  /** 2.1p: what the company really is, with its agency and whether it is a paused client space. */
  kind: z.enum(["standard", "agency", "client"]).nullish().catch(null),
  agency: z.object({ id: z.string(), name: z.string() }).nullish().catch(null),
  paused: z.boolean().nullish(),
});

export type CompanyKind = "standard" | "agency" | "client";

export interface CompanyRow {
  id: string;
  name: string;
  status: CompanyStatus;
  /** The last paid day, when a closing is scheduled. */
  closingAt: string | null;
  suspendedAt: string | null;
  suspendedReason: string | null;
  createdDate: string;
  members: number;
  planName: string | null;
  /** The agency that pays for this client space: the plan is the one of the agency. */
  coveredBy: string | null;
  subscriptionStatus: string | null;
  /** The oldest active owner: its name (empty when the account has none) and email; `null` when it has none. */
  owner: { name: string; email: string } | null;
  /** How many active owners it has (`+1` next to the owner when there are more). */
  ownersCount: number;
  kind: CompanyKind;
  /** The agency of a client space, as the backend names it. */
  agencyName: string | null;
  /** A paused client space: nobody enters it. */
  paused: boolean;
}

function toRow(wire: z.infer<typeof companyWire>): CompanyRow {
  return {
    owner: wire.owner == null ? null : { name: wire.owner.name, email: wire.owner.email },
    ownersCount: wire.owners_count ?? (wire.owner == null ? 0 : 1),
    kind: wire.kind ?? "standard",
    agencyName: wire.kind === "client" ? (wire.agency?.name ?? null) : null,
    paused: wire.paused === true,
    id: String(wire.id),
    name: wire.name,
    // A status the web does not know is shown as closed: nothing can be done to it from here
    status: isCompanyStatus(wire.status) ? wire.status : "closed",
    closingAt: wire.closing_at ?? null,
    suspendedAt: wire.suspended_at ?? null,
    suspendedReason: wire.suspended_reason ?? null,
    createdDate: wire.created_date,
    members: wire.members_count ?? 0,
    planName: wire.plan_name ?? wire.plan_code ?? null,
    coveredBy: wire.covered_by_agency === true ? (wire.agency?.name ?? null) : null,
    subscriptionStatus: wire.subscription_status ?? null,
  };
}

function call<S extends z.ZodType>(
  session: SessionData,
  method: HttpMethod,
  path: string,
  schema: S,
  options: { body?: unknown; query?: Record<string, string | number> } = {},
): Promise<Result<Output<S>, ApiError>> {
  return tenshi().request({ method, path, accessToken: session.at, schema, ...options });
}

/** `GET /organization/get_all`: one page of the companies, searched, sorted and filtered by status by the backend. */
export async function listCompanies(
  session: SessionData,
  query: Record<string, string | number>,
): Promise<Result<{ rows: CompanyRow[]; total: number }, ApiError>> {
  const result = await call(session, "GET", "/organization/get_all", listEnvelope(companyWire), {
    query,
  });
  if (!result.ok) return result;
  return {
    ok: true,
    value: {
      rows: result.value.data.map(toRow),
      total: result.value.pagination?.total ?? result.value.data.length,
    },
  };
}

/** `GET /organization/get`: one company. The platform reads any; a 404 means it does not exist. */
export async function getCompany(
  session: SessionData,
  id: string,
): Promise<Result<CompanyRow, ApiError>> {
  const result = await call(session, "GET", "/organization/get", envelope(companyWire), {
    query: { id },
  });
  return result.ok ? { ok: true, value: toRow(result.value.data) } : result;
}

const anyData = envelope(z.unknown());

/** `POST /organization/suspend`: stops the company. The reason (3 to 500 characters) goes to the owner by email. */
export async function suspendCompany(
  session: SessionData,
  id: string,
  reason: string,
): Promise<Result<true, ApiError>> {
  const result = await call(session, "POST", "/organization/suspend", anyData, {
    query: { id },
    body: { reason },
  });
  return result.ok ? { ok: true, value: true } : result;
}

/** `POST /organization/reactivate`: the company works again and the days it could not use are given back. */
export async function reactivateCompany(
  session: SessionData,
  id: string,
): Promise<Result<true, ApiError>> {
  const result = await call(session, "POST", "/organization/reactivate", anyData, {
    query: { id },
  });
  return result.ok ? { ok: true, value: true } : result;
}

const tokensSchema = envelope(
  z.object({ access_token: z.string().min(1), refresh_token: z.string().min(1) }),
);

/** `POST /organization/support_session`: new tokens inside the company, marked as a support visit. */
export async function startSupportVisit(
  session: SessionData,
  id: string,
  reason: string,
): Promise<Result<Tokens, ApiError>> {
  const result = await call(session, "POST", "/organization/support_session", tokensSchema, {
    query: { id },
    body: { reason },
  });
  if (!result.ok) return result;
  return {
    ok: true,
    value: {
      accessToken: result.value.data.access_token,
      refreshToken: result.value.data.refresh_token,
    },
  };
}

/** `POST /organization/support_session/end`: new tokens without a company (the person is back on the platform). */
export async function endSupportVisit(session: SessionData): Promise<Result<Tokens, ApiError>> {
  const result = await call(session, "POST", "/organization/support_session/end", tokensSchema);
  if (!result.ok) return result;
  return {
    ok: true,
    value: {
      accessToken: result.value.data.access_token,
      refreshToken: result.value.data.refresh_token,
    },
  };
}

const visitWire = z.object({
  id: z.union([z.string(), z.number()]),
  user_name: text,
  reason: z.string(),
  mode: z.enum(["read", "write"]),
  started_at: z.string(),
  ends_at: z.string(),
  ended_at: text,
});

export interface SupportVisitRow {
  id: string;
  /** The name of who entered (the backend never sends the email); `null` when the account has no name. */
  userName: string | null;
  reason: string;
  mode: "read" | "write";
  startedAt: string;
  endsAt: string;
  endedAt: string | null;
}

/** `GET /organization/support_visits`: who entered the active company as support, newest first. */
export async function listSupportVisits(
  session: SessionData,
  query: { page: number; size: number },
): Promise<Result<{ rows: SupportVisitRow[]; total: number }, ApiError>> {
  const result = await call(
    session,
    "GET",
    "/organization/support_visits",
    listEnvelope(visitWire),
    { query },
  );
  if (!result.ok) return result;
  return {
    ok: true,
    value: {
      rows: result.value.data.map((wire) => ({
        id: String(wire.id),
        userName: wire.user_name ?? null,
        reason: wire.reason,
        mode: wire.mode,
        startedAt: wire.started_at,
        endsAt: wire.ends_at,
        endedAt: wire.ended_at ?? null,
      })),
      total: result.value.pagination?.total ?? result.value.data.length,
    },
  };
}
