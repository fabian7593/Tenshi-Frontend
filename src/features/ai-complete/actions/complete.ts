"use server";

import { z } from "zod";
import { requireContext } from "@/features/auth/server";
import { hasWallet } from "@/features/credits/server";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { mayComplete } from "../access";
import { completeForm, getAiForms } from "../dal/forms";
import { DESCRIPTION_MAX, readValues, type AiValues } from "../rules";

export type CompleteState =
  /** `credits`: what it spent; `null` where nothing is charged. */
  { ok: true; proposal: AiValues; credits: number | null } | { ok: false; view: ErrorView };

const input = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_.]{0,99}$/),
  description: z.string().trim().min(1).max(DESCRIPTION_MAX),
  values: z.record(z.string().max(100), z.unknown()),
});

/**
 * Asks the AI to fill the form [key] from what the person describes. It saves nothing: it answers a proposal. The form is
 * read again from the backend, which says whether this person may fill it, so only its fields go out and only its fields
 * come back, whatever the browser sent.
 */
export async function completeFormAction(
  key: string,
  description: string,
  values: AiValues,
): Promise<CompleteState> {
  const { session, context } = await requireContext();
  if (!mayComplete(context)) return { ok: false, view: { kind: "forbidden" } };
  const parsed = input.safeParse({ key, description, values });
  if (!parsed.success) return { ok: false, view: { kind: "refused" } };
  const forms = await getAiForms(session);
  if (!forms.ok) return { ok: false, view: errorViewOf(forms.error) };
  const form = forms.value.find((item) => item.key === parsed.data.key);
  if (form === undefined) return { ok: false, view: { kind: "forbidden" } };
  const result = await completeForm(
    session,
    form.key,
    parsed.data.description,
    readValues(form, parsed.data.values),
  );
  if (!result.ok) return { ok: false, view: errorViewOf(result.error) };
  return {
    ok: true,
    proposal: readValues(form, result.value.values),
    credits: form.charged && hasWallet(context) ? result.value.credits : null,
  };
}
