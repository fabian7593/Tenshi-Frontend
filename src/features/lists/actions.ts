"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireContext } from "@/features/auth/server";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { translationsPatchSchema } from "@/lib/i18n/translations";
import { can } from "@/lib/session";
import { orderOptions, removeOption, saveOption } from "./dal/lists";
import {
  LIST_PERMISSIONS as P,
  OPTION_DESCRIPTION_MAX,
  OPTION_NAME_MAX,
  isListType,
  type ListState,
} from "./rules";

/**
 * The changes to a list of options. Each action asks the session for its permission first, checks what the browser sent, and
 * lets the backend judge again. A failure comes back as codes, never as the `info` of the backend.
 */

const FORBIDDEN: ErrorView = { kind: "forbidden" };
const INVALID: ErrorView = { kind: "refused" };

const idSchema = z.number().int().positive();
const draftSchema = z.object({
  name: z.string().trim().min(1).max(OPTION_NAME_MAX),
  description: z.string().trim().max(OPTION_DESCRIPTION_MAX),
});
const orderSchema = z.array(idSchema).min(1).max(1000);

/** The page of the lists says how many options each one has; the one of the list, which. */
function changed(type: string): ListState {
  revalidatePath("/platform/lists");
  revalidatePath(`/platform/lists/${type}`);
  return { ok: true };
}

/**
 * Adds an option (`id` is `null`) or edits one. `translations` has only the names that changed in other languages (`null`: none
 * did). An option that was removed with the same name comes back.
 */
export async function saveOptionAction(
  type: string,
  id: number | null,
  draft: unknown,
  translations: unknown,
): Promise<ListState> {
  const { session, context } = await requireContext();
  if (!can(context, id === null ? P.create : P.update)) return { view: FORBIDDEN };
  const parsed = draftSchema.safeParse(draft);
  const texts = translationsPatchSchema.nullable().safeParse(translations);
  const known = id === null || idSchema.safeParse(id).success;
  if (!isListType(type) || !known || !parsed.success || !texts.success) return { view: INVALID };
  const { name, description } = parsed.data;
  const result = await saveOption(session, id, {
    type,
    name,
    description: description === "" ? null : description,
    ...(texts.data === null ? {} : { translations: texts.data }),
  });
  return result.ok ? changed(type) : { view: errorViewOf(result.error) };
}

/** Removes an option: forms stop offering it, and what already has it keeps its name. */
export async function removeOptionAction(type: string, id: number): Promise<ListState> {
  const { session, context } = await requireContext();
  if (!can(context, P.remove)) return { view: FORBIDDEN };
  if (!isListType(type) || !idSchema.safeParse(id).success) return { view: INVALID };
  const result = await removeOption(session, id);
  return result.ok ? changed(type) : { view: errorViewOf(result.error) };
}

/** Saves the order of a list: every option of it, once. */
export async function orderOptionsAction(type: string, ids: readonly number[]): Promise<ListState> {
  const { session, context } = await requireContext();
  if (!can(context, P.update)) return { view: FORBIDDEN };
  const order = orderSchema.safeParse(ids);
  if (!isListType(type) || !order.success) return { view: INVALID };
  const result = await orderOptions(session, type, order.data);
  return result.ok ? changed(type) : { view: errorViewOf(result.error) };
}
