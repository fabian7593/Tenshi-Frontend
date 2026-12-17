"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { can } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { getStopped, putRules } from "../dal/rules";
import {
  HARMFUL_LEVELS,
  STOPPED_DAYS,
  STOPPED_PAGE,
  cleanRules,
  type RulesView,
  type StoppedPage,
} from "../company-rules";

/** What saving answers: the rules as the backend has them now, or why not. */
export type RulesState = { ok: true; rules: RulesView } | { ok?: false; view: ErrorView };

/** A page of the questions stopped, or why not. */
export type StoppedState = { ok: true; page: StoppedPage } | { ok?: false; view: ErrorView };

const FORBIDDEN: ErrorView = { kind: "forbidden" };
const INVALID: ErrorView = { kind: "refused" };

/** The shape only: the backend checks the sizes again and answers which field is too long. */
const draftSchema = z.object({
  rules: z.object({
    business: z.string().max(2000),
    onlyWork: z.boolean(),
    competitors: z.array(z.string().max(500)).max(200),
    speakWell: z.boolean(),
    forbiddenTopics: z
      .array(z.object({ name: z.string().max(500), example: z.string().max(1000) }))
      .max(100),
    blockedWords: z.array(z.string().max(500)).max(500),
    noPromises: z.boolean(),
    harmful: z.enum(HARMFUL_LEVELS),
    message: z.string().max(2000),
  }),
  sharedWithClients: z.boolean().nullable(),
});

const stoppedSchema = z.object({
  days: z
    .number()
    .int()
    .refine((days) => (STOPPED_DAYS as readonly number[]).includes(days)),
  offset: z.number().int().min(0).max(100_000),
});

/**
 * 4d: saves the rules of the AI of the company entered (`ai.rules`). The backend refuses a text or a list too long
 * (`too_long`, with its field) and a topic without a name.
 */
export async function saveRulesAction(draft: unknown): Promise<RulesState> {
  const { session, context } = await requireContext();
  if (!can(context, "ai.rules")) return { view: FORBIDDEN };
  const parsed = draftSchema.safeParse(draft);
  if (!parsed.success) return { view: INVALID };
  const result = await putRules(session, {
    rules: cleanRules(parsed.data.rules),
    sharedWithClients: parsed.data.sharedWithClients,
  });
  if (!result.ok) return { view: errorViewOf(result.error) };
  revalidatePath("/org/ai");
  return { ok: true, rules: result.value };
}

/** 4d: a page of the questions the rules stopped (`ai.rules`), for another period or "More". */
export async function loadStoppedAction(query: unknown): Promise<StoppedState> {
  const { session, context } = await requireContext();
  if (!can(context, "ai.rules")) return { view: FORBIDDEN };
  const parsed = stoppedSchema.safeParse(query);
  if (!parsed.success) return { view: INVALID };
  const result = await getStopped(session, { ...parsed.data, limit: STOPPED_PAGE });
  if (!result.ok) return { view: errorViewOf(result.error) };
  return { ok: true, page: result.value };
}
