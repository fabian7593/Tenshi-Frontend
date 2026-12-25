import "server-only";
import { z } from "zod";
import { envelope, listEnvelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import {
  isLeadKind,
  isLeadStatus,
  type LeadForm,
  type LeadKind,
  type LeadStatus,
} from "../schemas";

const leadWire = z.object({
  id: z.union([z.string(), z.number()]),
  kind: z.string(),
  email: z.string(),
  name: z.string().nullish(),
  company: z.string().nullish(),
  message: z.string().nullish(),
  language: z.string().nullish(),
  status: z.string(),
  notes: z.string().nullish(),
  created_date: z.string(),
});

export interface LeadRow {
  id: string;
  kind: LeadKind;
  email: string;
  name: string;
  company: string;
  message: string;
  /** The language of the page they wrote from. */
  language: string;
  status: LeadStatus;
  notes: string;
  at: string;
}

/** `POST /leads`, public: the backend always answers the same, also when the email was already there. */
export async function sendLead(
  lead: LeadForm,
  language: string,
  clientIp: string | undefined,
): Promise<Result<unknown, ApiError>> {
  const written = Object.fromEntries(Object.entries(lead).filter(([, value]) => value !== ""));
  return tenshi().request({
    method: "POST",
    path: "/leads",
    body: { ...written, language },
    clientIp,
    schema: envelope(z.unknown()),
  });
}

/** `GET /leads/get_all`, newest first. The search looks in the name, the email and the company. */
export async function listLeads(
  session: SessionData,
  query: Record<string, string | number>,
): Promise<Result<{ rows: LeadRow[]; total: number }, ApiError>> {
  const result = await tenshi().request({
    path: "/leads/get_all",
    accessToken: session.at,
    query,
    schema: listEnvelope(leadWire),
  });
  if (!result.ok) return result;
  const rows = result.value.data.map((row): LeadRow => ({
    id: String(row.id),
    kind: isLeadKind(row.kind) ? row.kind : "demo",
    email: row.email,
    name: row.name ?? "",
    company: row.company ?? "",
    message: row.message ?? "",
    language: row.language ?? "",
    status: isLeadStatus(row.status) ? row.status : "new",
    notes: row.notes ?? "",
    at: row.created_date,
  }));
  return { ok: true, value: { rows, total: result.value.pagination?.total ?? rows.length } };
}

/** `PUT /leads/edit`: the status and the notes of the team. */
export async function changeLead(
  session: SessionData,
  { id, ...change }: { id: string; status: LeadStatus; notes: string },
): Promise<Result<unknown, ApiError>> {
  return tenshi().request({
    method: "PUT",
    path: "/leads/edit",
    query: { id },
    accessToken: session.at,
    body: change,
    schema: envelope(z.unknown()),
  });
}

/** `DELETE /leads/delete`: the personal data is removed for good. */
export async function removeLead(
  session: SessionData,
  id: string,
): Promise<Result<unknown, ApiError>> {
  return tenshi().request({
    method: "DELETE",
    path: "/leads/delete",
    query: { id },
    accessToken: session.at,
    schema: envelope(z.unknown()),
  });
}
