"use server";

import { revalidatePath } from "next/cache";
import { requireContext } from "@/features/auth/server";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { can } from "@/lib/session";
import { changeLead, removeLead } from "../dal/leads";
import { leadChangeSchema, leadIdSchema } from "../schemas";

export type LeadActionResult = { ok: true } | { ok: false; backend: ErrorView };

const FORBIDDEN: LeadActionResult = { ok: false, backend: { kind: "forbidden" } };
const REFUSED: LeadActionResult = { ok: false, backend: { kind: "refused" } };

/** The status and the notes of a contact (`lead.update`). */
export async function changeLeadAction(input: unknown): Promise<LeadActionResult> {
  const access = await requireContext();
  if (!can(access.context, "lead.update")) return FORBIDDEN;
  const parsed = leadChangeSchema.safeParse(input);
  if (!parsed.success) return REFUSED;
  const result = await changeLead(access.session, parsed.data);
  if (!result.ok) return { ok: false, backend: errorViewOf(result.error) };
  revalidatePath("/platform/leads");
  return { ok: true };
}

/** Deletes a contact for good (`lead.delete`). */
export async function removeLeadAction(id: unknown): Promise<LeadActionResult> {
  const access = await requireContext();
  if (!can(access.context, "lead.delete")) return FORBIDDEN;
  const parsed = leadIdSchema.safeParse(id);
  if (!parsed.success) return REFUSED;
  const result = await removeLead(access.session, parsed.data);
  if (!result.ok) return { ok: false, backend: errorViewOf(result.error) };
  revalidatePath("/platform/leads");
  return { ok: true };
}
