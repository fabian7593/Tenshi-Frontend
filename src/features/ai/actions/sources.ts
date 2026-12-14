"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { hasModule } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import {
  addSource,
  getExtraction,
  getSourceLimits,
  putInstructions,
  removeSource,
  shareSource,
} from "../dal/sources";
import type { ExtractionView, InstructionsView, SourceLimits, SourceRow } from "../sources-rules";

/** The page of the sources: what an action changed is drawn again from the backend. */
const HREF = "/ai/sources";
const FORBIDDEN: ErrorView = { kind: "forbidden" };
const INVALID: ErrorView = { kind: "refused" };

export type InstructionsState =
  { ok: true; view: InstructionsView } | { ok?: false; error: ErrorView };
export type DoneState = { ok: true } | { ok?: false; error: ErrorView };
export type ExtractionState =
  { ok: true; extraction: ExtractionView } | { ok?: false; error: ErrorView };
export type AddedState = { ok: true; source: SourceRow } | { ok?: false; error: ErrorView };

const instructionsSchema = z.object({
  scope: z.enum(["space", "person"]),
  // The backend caps each scope; this only keeps a huge body away
  text: z.string().max(20_000),
  shared: z.boolean().optional(),
});
const idSchema = z.number().int().positive();

async function aiContext() {
  const { session, context } = await requireContext();
  return { session, allowed: hasModule(context, "ai") };
}

/**
 * Writes the instructions of the space or my own (an empty text removes them). The backend asks `ai.instructions` for
 * the space (403) and refuses them without companies (409).
 */
export async function saveInstructionsAction(change: unknown): Promise<InstructionsState> {
  const { session, allowed } = await aiContext();
  if (!allowed) return { error: FORBIDDEN };
  const parsed = instructionsSchema.safeParse(change);
  if (!parsed.success) return { error: INVALID };
  const result = await putInstructions(session, parsed.data);
  if (!result.ok) return { error: errorViewOf(result.error) };
  revalidatePath(HREF);
  return { ok: true, view: result.value };
}

/** Deletes a source for good (`rag.delete`; in a company also `rag.manage`, asked by the backend). */
export async function removeSourceAction(id: unknown): Promise<DoneState> {
  const { session, allowed } = await aiContext();
  if (!allowed) return { error: FORBIDDEN };
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { error: INVALID };
  const result = await removeSource(session, parsed.data);
  if (!result.ok) return { error: errorViewOf(result.error) };
  revalidatePath(HREF);
  return { ok: true };
}

/** An agency shares a source with its client workspaces, read only, or stops sharing it. */
export async function shareSourceAction(id: unknown, shared: unknown): Promise<DoneState> {
  const { session, allowed } = await aiContext();
  if (!allowed) return { error: FORBIDDEN };
  const parsed = z.tuple([idSchema, z.boolean()]).safeParse([id, shared]);
  if (!parsed.success) return { error: INVALID };
  const result = await shareSource(session, parsed.data[0], parsed.data[1]);
  if (!result.ok) return { error: errorViewOf(result.error) };
  revalidatePath(HREF);
  return { ok: true };
}

/** How the extraction of the text of a PDF or a Word file goes (the page asks while it is read). */
export async function extractionAction(id: unknown): Promise<ExtractionState> {
  const { session, allowed } = await aiContext();
  if (!allowed) return { error: FORBIDDEN };
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { error: INVALID };
  const result = await getExtraction(session, parsed.data);
  return result.ok ? { ok: true, extraction: result.value } : { error: errorViewOf(result.error) };
}

/** Adds the text of a finished extraction to the sources (the limits of the plan apply: 402). */
export async function addExtractedAction(extractionId: unknown): Promise<AddedState> {
  const { session, allowed } = await aiContext();
  if (!allowed) return { error: FORBIDDEN };
  const parsed = idSchema.safeParse(extractionId);
  if (!parsed.success) return { error: INVALID };
  const result = await addSource(session, { extractionId: parsed.data });
  if (!result.ok) return { error: errorViewOf(result.error) };
  revalidatePath(HREF);
  return { ok: true, source: result.value };
}

export type LimitsState = { ok: true; limits: SourceLimits } | { ok?: false; error: ErrorView };

/** Before an upload: the sources against the plan and what indexing about [chars] characters costs. */
export async function sourceLimitsAction(chars: unknown): Promise<LimitsState> {
  const { session, allowed } = await aiContext();
  if (!allowed) return { error: FORBIDDEN };
  const parsed = z.number().int().min(1).max(100_000_000).safeParse(chars);
  if (!parsed.success) return { error: INVALID };
  const result = await getSourceLimits(session, parsed.data);
  return result.ok ? { ok: true, limits: result.value } : { error: errorViewOf(result.error) };
}
