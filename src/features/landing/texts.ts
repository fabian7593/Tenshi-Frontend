import { z } from "zod";
import {
  heroOf,
  sectionsOf,
  type LandingConfig,
  type LandingSection,
} from "@/lib/frontend-config/landing";

/**
 * The words of the landing: `content/landing/<language>.json` (specs/150-landing.md, section 3). Pure module: the page, the
 * command line and the tests validate with this same schema. The lengths are the ones the design holds in every language;
 * the message of a wrong one says how many letters fit.
 */

const line = (max: number) => z.string().trim().min(1).max(max);

/** The pieces of interface a benefit can show. All are drawn with the words of `preview`. */
export const LANDING_PIECES = ["list", "chart", "notice", "phone", "calendar", "document"] as const;
export type LandingPiece = (typeof LANDING_PIECES)[number];

/** How a row of the example looks: finished, being done, or waiting. */
export const ROW_TONES = ["done", "active", "next"] as const;
export type RowTone = (typeof ROW_TONES)[number];

export const ACCESS_LEVELS = ["full", "view", "none"] as const;
export type AccessLevel = (typeof ACCESS_LEVELS)[number];

const item = z.object({ title: line(70), body: line(240) }).strict();
const items = (min: number, max: number) => z.array(item).min(min).max(max);

/** A piece of the product as the visitor would see it: the name of a screen and three to five rows. */
const previewSchema = z
  .object({
    title: line(24),
    menu: z.array(line(18)).min(2).max(5),
    chart: line(30),
    rows: z
      .array(
        z
          .object({
            title: line(44),
            detail: line(44),
            state: line(16),
            tone: z.enum(ROW_TONES).default("next"),
          })
          .strict(),
      )
      .min(3)
      .max(5),
  })
  .strict();

/** Who may do what: the roles down, the parts of the product across. */
const accessSchema = z
  .object({
    title: line(40),
    areas: z.array(line(16)).min(2).max(4),
    roles: z
      .array(z.object({ name: line(24), levels: z.array(z.enum(ACCESS_LEVELS)) }).strict())
      .min(2)
      .max(5),
  })
  .strict()
  .refine((access) => access.roles.every((role) => role.levels.length === access.areas.length), {
    error: "each role needs one level for each area",
  });

/** A real question to the AI of the product, what it answers and the sentence it took the answer from. */
const exampleSchema = z
  .object({
    question: line(140),
    answer: line(420),
    source: z
      .object({ title: line(60), before: line(260), quote: line(200), after: line(260) })
      .strict(),
  })
  .strict();

export const landingTextsSchema = z
  .object({
    $schema: z.string().optional(),
    /** The title and the description in a search engine and in a shared link. */
    seo: z.object({ title: line(70), description: line(180) }).strict(),
    /** The main button; without it, the usual words of the kind ("Create your account"). */
    action: line(28).optional(),
    hero: z
      .object({ title: line(90), body: line(220).optional(), note: line(90).optional() })
      .strict(),
    preview: previewSchema.optional(),
    access: accessSchema.optional(),
    example: exampleSchema.optional(),
    benefits: z
      .object({
        title: line(80),
        items: z
          .array(item.extend({ piece: z.enum(LANDING_PIECES).optional() }))
          .min(2)
          .max(6),
      })
      .strict()
      .optional(),
    steps: z
      .object({ title: line(80), items: items(2, 5) })
      .strict()
      .optional(),
    audience: z
      .object({ title: line(80), items: items(2, 6) })
      .strict()
      .optional(),
    plans: z
      .object({ title: line(80), body: line(240).optional() })
      .strict()
      .optional(),
    security: z
      .object({ title: line(80), items: items(2, 8) })
      .strict()
      .optional(),
    questions: z
      .object({
        title: line(80),
        items: z
          .array(z.object({ question: line(140), answer: line(700) }).strict())
          .min(2)
          .max(12),
      })
      .strict()
      .optional(),
    form: z
      .object({ title: line(80), body: line(240).optional() })
      .strict()
      .optional(),
    closing: z
      .object({ title: line(90), body: line(200).optional() })
      .strict()
      .optional(),
  })
  .strict();

export type LandingTexts = z.output<typeof landingTextsSchema>;

/** The folder of the project with one file per language. */
export const LANDING_FOLDER = "content/landing";

/** A file of words: the words, or what is wrong and where (never the value). */
export function readLandingTexts(
  text: string,
):
  { ok: true; texts: LandingTexts } | { ok: false; problems: { path: string; problem: string }[] } {
  let value: unknown;
  try {
    // A UTF-8 BOM would break JSON.parse
    value = JSON.parse(text.replace(/^﻿/, ""));
  } catch {
    return { ok: false, problems: [{ path: "(file)", problem: "is not valid JSON" }] };
  }
  const parsed = landingTextsSchema.safeParse(value);
  if (parsed.success) return { ok: true, texts: parsed.data };
  return {
    ok: false,
    problems: parsed.error.issues.map((issue) => ({
      path: issue.path.join(".") || "(file)",
      problem: issue.message,
    })),
  };
}

/** The parts of the configuration that these words lack: they are left out of the page. */
export function missingParts(landing: LandingConfig, texts: LandingTexts): string[] {
  const missing: string[] = sectionsOf(landing).filter((name) => texts[name] === undefined);
  const hero = heroOf(landing);
  if (hero === "window" && texts.preview === undefined) missing.push("preview");
  if (hero === "statement" && texts.access === undefined && texts.preview === undefined)
    missing.push("access");
  if (hero === "conversation" && texts.example === undefined) missing.push("example");
  return missing;
}

/** The sections that have words, in the order of the configuration. */
export const sectionsWithWords = (
  landing: LandingConfig,
  texts: LandingTexts,
): readonly LandingSection[] => sectionsOf(landing).filter((name) => texts[name] !== undefined);
