import { z } from "zod";

/**
 * The `LANDING` block of `tenshi-frontend-config.json` (specs/150-landing.md): whether `/` shows a public page to who has
 * no session, its kind, how it opens and its sections in order. The words are not here: this file travels inside the code
 * of every page, so they live in `content/landing/<language>.json`, like the legal texts.
 */

export const LANDING_TYPES = ["self-service", "demo", "ai", "waitlist"] as const;
export type LandingType = (typeof LANDING_TYPES)[number];

/** How the page opens: a window of the app, a statement, a conversation with the AI, or one sentence on the brand color. */
export const LANDING_HEROES = ["window", "statement", "conversation", "poster"] as const;
export type LandingHero = (typeof LANDING_HEROES)[number];

export const LANDING_SECTIONS = [
  "benefits",
  "steps",
  "example",
  "audience",
  "plans",
  "security",
  "questions",
  "form",
  "closing",
] as const;
export type LandingSection = (typeof LANDING_SECTIONS)[number];

export const landingSchema = z
  .object({
    ENABLED: z
      .boolean()
      .default(false)
      .describe(
        '"true": the address of the app shows the landing to visitors without a session. "false": it goes to the sign-in, as always',
      ),
    TYPE: z
      .enum(LANDING_TYPES)
      .default("self-service")
      .describe(
        '"self-service": people buy alone and see the prices. "demo": they ask for a demo first. "ai": the product is what its AI does. "waitlist": it is not ready yet',
      ),
    HERO: z
      .enum(["auto", ...LANDING_HEROES])
      .default("auto")
      .describe('How the page opens. "auto": the one of the type'),
    SECTIONS: z
      .array(z.enum(LANDING_SECTIONS))
      .optional()
      .describe("The sections after the opening, in order. Without it, the ones of the type"),
    IMAGE: z
      .string()
      .regex(/^\/(?!\/)[A-Za-z0-9._/-]+\.(png|jpe?g)$/i, "must be a png or jpg of /public")
      .optional()
      .describe("The picture of the links people share (1200 x 630), a file of /public"),
  })
  .strict()
  .default({ ENABLED: false, TYPE: "self-service", HERO: "auto" });

export type LandingConfig = z.output<typeof landingSchema>;

const HERO_OF: Readonly<Record<LandingType, LandingHero>> = {
  "self-service": "window",
  demo: "statement",
  ai: "conversation",
  waitlist: "poster",
};

const SECTIONS_OF: Readonly<Record<LandingType, readonly LandingSection[]>> = {
  "self-service": ["benefits", "steps", "plans", "questions", "closing"],
  demo: ["steps", "audience", "security", "questions", "form"],
  ai: ["benefits", "plans", "questions", "closing"],
  waitlist: [],
};

type Shape = Pick<LandingConfig, "TYPE" | "HERO" | "SECTIONS">;

export const heroOf = ({ TYPE, HERO }: Shape): LandingHero =>
  HERO === "auto" ? HERO_OF[TYPE] : HERO;

/** The main button of these kinds leads to a form of the page. */
export const asksForContact = (type: LandingType): boolean =>
  type === "demo" || type === "waitlist";

/** The form is a section of its own unless the opening carries the field (`poster`). */
const needsFormSection = (shape: Shape): boolean =>
  asksForContact(shape.TYPE) && heroOf(shape) !== "poster";

/** The sections after the opening, in order: the ones of the project, or the ones of the type. */
export function sectionsOf(shape: Shape): readonly LandingSection[] {
  if (shape.SECTIONS !== undefined) return shape.SECTIONS;
  const usual = SECTIONS_OF[shape.TYPE];
  return needsFormSection(shape) && !usual.includes("form") ? [...usual, "form"] : usual;
}

/** The first combination that makes no sense, or `null`. A landing that is off is not judged. */
export function landingProblem(landing: LandingConfig): { path: string; problem: string } | null {
  if (!landing.ENABLED) return null;
  const path = "LANDING.SECTIONS";
  const sections = sectionsOf(landing);
  const twice = sections.find((name, index) => sections.indexOf(name) !== index);
  if (twice !== undefined) return { path, problem: `has "${twice}" twice` };
  if (needsFormSection(landing) && !sections.includes("form"))
    return {
      path,
      problem: `needs "form": the main button of a "${landing.TYPE}" landing leads to it (or HERO "poster", which carries the field)`,
    };
  if (heroOf(landing) === "conversation" && sections.includes("example"))
    return {
      path,
      problem: 'has "example", and the opening "conversation" already shows that same example',
    };
  return null;
}
