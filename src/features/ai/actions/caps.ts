"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { can } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { setCap } from "../dal/caps";
import { CAP_MAX, type CapChange, type CapsView } from "../rules";

/** What saving a cap answers: the caps as the backend has them now, or why not. */
export type CapState = { ok: true; caps: CapsView } | { ok?: false; view: ErrorView };

const FORBIDDEN: ErrorView = { kind: "forbidden" };
const INVALID: ErrorView = { kind: "refused" };

const changeSchema = z
  .object({
    scope: z.enum(["wallet", "role", "user"]),
    subject: z.string().min(1).max(100).nullable(),
    monthlyCredits: z.number().int().min(0).max(CAP_MAX).nullable(),
  })
  .refine((change) => (change.scope === "wallet") === (change.subject === null));

/**
 * Sets or removes one monthly cap of AI credits (`organization.billing`): the whole company, a role or one person. The
 * backend refuses a role or a person at the level of who asks or above (403) and a cap while the caps are off (409).
 */
export async function setCapAction(change: unknown): Promise<CapState> {
  const { session, context } = await requireContext();
  if (!can(context, "organization.billing")) return { view: FORBIDDEN };
  const parsed = changeSchema.safeParse(change);
  if (!parsed.success) return { view: INVALID };
  const result = await setCap(session, parsed.data satisfies CapChange);
  if (!result.ok) return { view: errorViewOf(result.error) };
  revalidatePath("/org/ai");
  return { ok: true, caps: result.value };
}
