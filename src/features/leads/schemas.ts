import { z } from "zod";
import type { TableSpec } from "@/lib/table";
import { emailField, type FieldErrors } from "@/lib/validation";

/** The contacts of the landing (module `leads` of the backend, specs/150-landing.md, section 5). */

/** What the visitor asked for: a demo, or to be told when the product opens. */
export const LEAD_KINDS = ["demo", "waitlist"] as const;
export type LeadKind = (typeof LEAD_KINDS)[number];

export const LEAD_STATUSES = ["new", "contacted", "won", "lost"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const isLeadKind = (value: unknown): value is LeadKind =>
  (LEAD_KINDS as readonly unknown[]).includes(value);
export const isLeadStatus = (value: unknown): value is LeadStatus =>
  (LEAD_STATUSES as readonly unknown[]).includes(value);

const NAME_MAX = 120;
const MESSAGE_MAX = 2000;
export const NOTES_MAX = 4000;

const optional = (max: number) => z.string().trim().max(max, "tooLong").default("");

/** The form of the landing. A demo needs a name to answer to; the waiting list asks only for the email. */
export const leadFormSchema = z
  .object({
    kind: z.enum(LEAD_KINDS),
    email: emailField.max(254, "tooLong"),
    name: optional(NAME_MAX),
    company: optional(NAME_MAX),
    message: optional(MESSAGE_MAX),
    // Only a robot fills it in. The backend decides what to do with it (and answers the same), so any value is let through
    website: z.string().max(500).catch("robot").default(""),
  })
  .superRefine((lead, context) => {
    if (lead.kind === "demo" && lead.name === "")
      context.addIssue({ code: "custom", path: ["name"], message: "required" });
  });
export type LeadForm = z.output<typeof leadFormSchema>;

/** The fields a person sees, which stay written after an error. */
export const LEAD_FIELDS = ["email", "name", "company", "message"] as const;
export type LeadField = (typeof LEAD_FIELDS)[number];

export interface LeadFormState {
  done?: boolean;
  /** Something that is not about one field. */
  error?: "tooManyRequests" | "unavailable" | "refused";
  fields?: FieldErrors;
  values?: Partial<Record<LeadField, string>>;
}

export const LEADS_TABLE: TableSpec = {
  sorts: ["name", "company", "kind", "status", "created_date"],
  filters: ["kind", "status"],
  defaultSort: { sort: "created_date", order: "desc" },
};

export const leadChangeSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9-]{1,64}$/),
  status: z.enum(LEAD_STATUSES),
  notes: z.string().trim().max(NOTES_MAX),
});

export const leadIdSchema = leadChangeSchema.shape.id;
