import { z } from "zod";
import type { ErrorView } from "@/lib/api-error";

/** Workspace ids are strings made of letters, digits, hyphens and underscores (never only digits). */
export const WORKSPACE_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** What a form of the agency answers: done, or the codes of what failed. */
export interface AgencyState {
  ok?: true;
  view?: ErrorView;
}

const status = z.enum(["active", "suspended", "closed"]);

export const overviewItemWire = z.object({
  id: z.string(),
  name: z.string(),
  status,
  transferred: z.boolean(),
  covered_by_agency: z.boolean(),
  members: z.object({ used: z.number(), limit: z.number().nullable() }),
  plan: z.object({ code: z.string().nullable(), name: z.string().nullable() }),
  subscription_status: z.string().nullable(),
  created_date: z.string(),
});

export const overviewWire = z.object({
  totals: z.object({
    clients: z.number(),
    by_status: z.record(z.string(), z.number()),
    members: z.number(),
    by_plan: z.array(
      z.object({
        plan_code: z.string().nullable(),
        /** Backend 2.1m.4: the name of the plan (shown instead of the code). */
        plan_name: z.string().nullish(),
        count: z.number(),
      }),
    ),
  }),
  items: z.array(overviewItemWire),
});

export const workspaceWire = z.object({
  id: z.string(),
  name: z.string(),
  status,
  slug: z.string().nullish(),
  transferred: z.boolean(),
  collaborator_role: z.string().nullish(),
  created_date: z.string(),
});

export const assignmentWire = z.object({
  user_id: z.string(),
  first_name: z.string().nullable(),
  last_name: z.string().nullable(),
  email: z.string().nullable(),
  assigned_by: z.string().nullable(),
  created_date: z.string(),
});

export const ruleWire = z.object({
  agency_role: z.string(),
  client_role: z.string(),
  scope: z.enum(["all", "assigned"]),
  updated_by: z.string().nullable(),
  updated_date: z.string(),
});

export const enterableWire = z.object({
  id: z.string(),
  name: z.string(),
  status: z.enum(["active", "suspended"]),
  agency_id: z.string(),
  agency_name: z.string(),
  agency_role: z.string(),
  client_role: z.string(),
});

export const accessWire = z.object({
  agency_name: z.string(),
  state: z.enum(["pending", "collaborator"]),
  collaborator_role: z.string().nullable(),
  transferred_at: z.string(),
});

export type ClientStatus = z.infer<typeof status>;

export interface ClientRow {
  id: string;
  name: string;
  status: ClientStatus;
  transferred: boolean;
  covered: boolean;
  members: { used: number; limit: number | null };
  planName: string | null;
  planCode: string | null;
  createdAt: string;
}

export interface ClientTotals {
  clients: number;
  members: number;
  byStatus: Readonly<Record<string, number>>;
  /** `name`: the name of the plan, shown before the code (`null`: no plan, or a backend that does not say). */
  byPlan: readonly { code: string | null; name: string | null; count: number }[];
}

export interface Assignment {
  userId: string;
  name: string;
  email: string | null;
  assignedBy: string | null;
}

export interface AgencyRule {
  agencyRole: string;
  clientRole: string;
  scope: "all" | "assigned";
}

export interface EnterableClient {
  id: string;
  name: string;
  status: "active" | "suspended";
  agencyId: string;
  agencyName: string;
}

export interface AgencyAccess {
  agencyName: string;
  state: "pending" | "collaborator";
  collaboratorRole: string | null;
}
