"use server";

import { z } from "zod";
import type { ErrorView } from "@/lib/api-error";
import type { SessionData } from "@/lib/session/payload";
import { requireContext } from "@/features/auth/server";
import { mayPrompts, type PROMPT_PERMISSIONS } from "../access";
import {
  activateVersion,
  createPrompt,
  describePrompt,
  getPrompt,
  promptRefusal,
  publishVersion,
  renderVersion,
  rollBack,
  saveVersion,
  startTest,
  stopTest,
} from "../dal/prompts";
import {
  isStill,
  MAX_ABOUT,
  MAX_KEY,
  MAX_NOTES,
  MAX_SHARE,
  MAX_TEMPERATURE,
  MAX_TEXT,
  PROMPT_KEY,
  versionOf,
  type PromptDetail,
  type Seen,
} from "../rules";

/** What an action answers: its value, or why not. */
export type Answer<T = null> = { ok: true; value: T } | { ok?: false; view: ErrorView };

const FORBIDDEN = { view: { kind: "forbidden" } } as const;
const REFUSED = { view: { kind: "refused" } } as const;
/** Somebody else changed which version answers while the person was deciding. */
const CHANGED = { view: { kind: "refused", reason: "prompt_changed" } } as const;

const key = z.string().max(MAX_KEY).regex(PROMPT_KEY);
const version = z.number().int().min(1).max(1_000_000);
const seen = z.object({
  active: version.nullable(),
  previous: version.nullable(),
  test: version.nullable(),
});
const about = z.string().trim().max(MAX_ABOUT);

/** The session of who may do this here, or `null` (the backend asks the same permission again). */
async function sessionFor(right: keyof typeof PROMPT_PERMISSIONS): Promise<SessionData | null> {
  const { context, session } = await requireContext();
  return mayPrompts(context, right) ? session : null;
}

/** [result] of the data layer as the answer of an action. */
const answer = <T>(
  result: { ok: true; value: T } | { ok: false; error: Parameters<typeof promptRefusal>[0] },
): Answer<T> =>
  result.ok ? { ok: true, value: result.value } : { view: promptRefusal(result.error) };

const promptInput = z.object({ key, about });

/** A new prompt, still without versions. */
export async function createPromptAction(input: z.infer<typeof promptInput>): Promise<Answer> {
  const session = await sessionFor("create");
  if (session === null) return FORBIDDEN;
  const read = promptInput.safeParse(input);
  if (!read.success) return REFUSED;
  return answer(await createPrompt(session, read.data.key, read.data.about));
}

/** What a prompt is for. */
export async function describePromptAction(input: z.infer<typeof promptInput>): Promise<Answer> {
  const session = await sessionFor("edit");
  if (session === null) return FORBIDDEN;
  const read = promptInput.safeParse(input);
  if (!read.success) return REFUSED;
  return answer(await describePrompt(session, read.data.key, read.data.about));
}

const versionInput = z.object({
  key,
  /** The draft that is changed; `null`: a new version. */
  draft: version.nullable(),
  /** The version the new one comes from; `null`: the first one. */
  base: version.nullable(),
  text: z.string().max(MAX_TEXT).regex(/\S/),
  temperature: z.number().min(0).max(MAX_TEMPERATURE).nullable(),
  notes: z.string().trim().max(MAX_NOTES),
});

/**
 * Saves a draft, new or the same one, and answers its number. A new one keeps the model and the shape of the answer of
 * the version it comes from: they are of the developer, and the browser never sends them.
 */
export async function saveVersionAction(
  input: z.infer<typeof versionInput>,
): Promise<Answer<number>> {
  const read = versionInput.safeParse(input);
  if (!read.success) return REFUSED;
  const session = await sessionFor(read.data.draft === null ? "create" : "edit");
  if (session === null) return FORBIDDEN;
  const { draft, base, text, temperature, notes } = read.data;
  const body = { template: text, temperature, notes };
  if (draft !== null || base === null)
    return answer(await saveVersion(session, read.data.key, draft, body));
  const prompt = await getPrompt(session, read.data.key);
  if (!prompt.ok) return answer(prompt);
  const from = versionOf(prompt.value, base);
  if (from === undefined) return { view: { kind: "notFound" } };
  return answer(
    await saveVersion(session, read.data.key, null, {
      ...body,
      model: from.model,
      output_schema: from.shape,
    }),
  );
}

/**
 * Runs [work] on the prompt as it is now, only when it still is what the person was seeing: these changes reach
 * everybody at once, so nobody steps on what another person has just decided.
 */
async function decide(
  input: { key: string; seen: Seen },
  work: (session: SessionData, prompt: PromptDetail) => Promise<Answer>,
): Promise<Answer> {
  const session = await sessionFor("publish");
  if (session === null) return FORBIDDEN;
  const read = z.object({ key, seen }).safeParse(input);
  if (!read.success) return REFUSED;
  const prompt = await getPrompt(session, read.data.key);
  if (!prompt.ok) return answer(prompt);
  return isStill(prompt.value, read.data.seen) ? work(session, prompt.value) : CHANGED;
}

/** A change of one version the window named. */
interface Named {
  key: string;
  version: number;
  seen: Seen;
}

/** [input.version] answers everybody from now on: a draft is published, one published before comes back. */
export async function publishAction(input: Named): Promise<Answer> {
  return decide(input, async (session, prompt) => {
    const chosen = versionOf(prompt, input.version);
    if (chosen === undefined) return { view: { kind: "notFound" } };
    return answer(
      chosen.state === "draft"
        ? await publishVersion(session, prompt.key, chosen.version, true)
        : await activateVersion(session, prompt.key, chosen.version),
    );
  });
}

/** Back to the version that answered before: only when it still is the one the window named. */
export async function goBackAction(input: Named): Promise<Answer> {
  return decide(input, async (session, prompt) =>
    prompt.previous === input.version ? answer(await rollBack(session, prompt.key)) : CHANGED,
  );
}

/** A part of the people get [input.version]. A draft is closed first: what is being measured cannot change. */
export async function startTestAction(input: {
  key: string;
  version: number;
  percent: number;
  seen: Seen;
}): Promise<Answer> {
  return decide(input, async (session, prompt) => {
    const percent = z.number().int().min(1).max(MAX_SHARE).safeParse(input.percent);
    const chosen = versionOf(prompt, input.version);
    if (!percent.success || chosen === undefined) return REFUSED;
    if (chosen.state === "draft") {
      const published = await publishVersion(session, prompt.key, chosen.version, false);
      if (!published.ok) return answer(published);
    }
    return answer(await startTest(session, prompt.key, chosen.version, percent.data));
  });
}

/** The test of [input.version] ends: the version that was active answers everybody again. */
export async function stopTestAction(input: Named): Promise<Answer> {
  return decide(input, async (session, prompt) =>
    prompt.test?.version === input.version ? answer(await stopTest(session, prompt.key)) : CHANGED,
  );
}

const previewInput = z.object({
  key,
  version,
  values: z.record(z.string().max(64), z.string().max(MAX_TEXT)),
});

/** The text the AI would get with these values: the server writes it, and no model is asked. */
export async function previewAction(input: z.infer<typeof previewInput>): Promise<Answer<string>> {
  const session = await sessionFor("read");
  if (session === null) return FORBIDDEN;
  const read = previewInput.safeParse(input);
  if (!read.success) return REFUSED;
  return answer(await renderVersion(session, read.data.key, read.data.version, read.data.values));
}
