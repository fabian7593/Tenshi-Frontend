import { z } from "zod";

/** Who an announcement goes to (backend `POST /email/announcements/*`). */
export const AUDIENCE_KINDS = ["everyone", "plans", "companies"] as const;
export type AudienceKind = (typeof AUDIENCE_KINDS)[number];

/** The limits of the backend (`AnnouncementService.LIMITS`). */
export const ANNOUNCEMENT_LIMITS = { subject: 150, body: 10_000, ids: 100 } as const;

/** One language of an announcement as the form holds it. */
export interface AnnouncementText {
  subject: string;
  body: string;
}

/** What the composer sends to the server actions. */
export interface AnnouncementInput {
  kind: AudienceKind;
  ids: string[];
  texts: Record<string, AnnouncementText>;
}

const idSchema = z.string().trim().min(1).max(100);
const textSchema = z.object({
  subject: z.string().max(ANNOUNCEMENT_LIMITS.subject),
  body: z.string().max(ANNOUNCEMENT_LIMITS.body),
});
const inputSchema = z.object({
  kind: z.enum(AUDIENCE_KINDS),
  ids: z.array(idSchema).max(ANNOUNCEMENT_LIMITS.ids),
  texts: z.record(z.string().max(10), textSchema),
});

/** Why a draft cannot be previewed or sent yet (each one has a text in `email.composer.problems`). */
export type DraftProblem = "noText" | "halfText" | "noAudience" | "invalid";

/**
 * The body of the backend from what the form holds: languages left empty are dropped, a language with only a subject
 * or only a body is a problem, and plans or companies need at least one chosen. The server actions check it again.
 */
export function readAnnouncementDraft(
  raw: unknown,
  languages: readonly string[],
):
  | {
      ok: true;
      body: {
        audience: { kind: AudienceKind; ids: string[] };
        texts: Record<string, AnnouncementText>;
      };
    }
  | { ok: false; problem: DraftProblem } {
  const parsed = inputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, problem: "invalid" };
  const { kind, ids, texts } = parsed.data;
  const written: Record<string, AnnouncementText> = {};
  for (const language of languages) {
    const text = texts[language];
    if (text === undefined) continue;
    const subject = text.subject.trim();
    const body = text.body.trim();
    if (subject === "" && body === "") continue;
    if (subject === "" || body === "") return { ok: false, problem: "halfText" };
    written[language] = { subject, body };
  }
  if (Object.keys(written).length === 0) return { ok: false, problem: "noText" };
  const chosen = kind === "everyone" ? [] : [...new Set(ids)];
  if (kind !== "everyone" && chosen.length === 0) return { ok: false, problem: "noAudience" };
  return { ok: true, body: { audience: { kind, ids: chosen }, texts: written } };
}
