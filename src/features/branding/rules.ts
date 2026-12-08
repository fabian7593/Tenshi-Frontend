import type { ErrorView } from "@/lib/api-error";
import { normalizeAccent } from "@/lib/design/brand";
import { SLUG_FORMAT, type BrandingView } from "./schemas";

/** Words a company cannot take as its address (the backend keeps the list; this one only saves a trip). */
const RESERVED = new Set(["admin", "api", "app", "www", "login"]);

/** What is wrong with a slug typed in the form, as the codes the backend would answer; `null` when it is fine. */
export function slugIssue(
  slug: string,
  limits: Pick<BrandingView["limits"], "slugMin" | "slugMax">,
): ErrorView | null {
  if (slug === "") return null;
  const refuse = (code: string, params?: Record<string, number>): ErrorView => ({
    kind: "refused",
    issues: [{ field: "slug", code, ...(params === undefined ? {} : { params }) }],
  });
  if (slug.length < limits.slugMin) return refuse("too_short", { min: limits.slugMin });
  if (slug.length > limits.slugMax) return refuse("too_long", { max: limits.slugMax });
  if (!SLUG_FORMAT.test(slug) || RESERVED.has(slug)) return refuse("invalid");
  return null;
}

/** A logo the browser already knows is wrong, before sending it: `size` or `type` (the backend still judges the pixels). */
export function logoProblemOf(
  file: { size: number; type: string },
  limits: Pick<BrandingView["limits"], "logoMaxBytes" | "logoTypes">,
): "size" | "type" | null {
  if (!limits.logoTypes.includes(file.type)) return "type";
  return file.size > limits.logoMaxBytes ? "size" : null;
}

/** The largest body the web route reads before it asks the backend: the logo limit is the backend's to judge. */
export const LOGO_ROUTE_CEILING = 1024 * 1024;

/** The accent of a form field: a `#rrggbb` text, an empty text (no color) or `undefined` for text that is not a color. */
export function readAccent(value: FormDataEntryValue | null): string | null | undefined {
  const text = typeof value === "string" ? value.trim() : "";
  if (text === "") return null;
  return normalizeAccent(text) ?? undefined;
}

/** A text field that may be left empty: the trimmed text, or `null` for "none". */
export function readOptional(value: FormDataEntryValue | null, max: number): string | null | false {
  const text = typeof value === "string" ? value.trim() : "";
  if (text === "") return null;
  return text.length > max ? false : text;
}

/** The reasons that tell the person to change plan (the brand page offers "Change plan" for them). */
export const isPlanBlock = (view: ErrorView | undefined): boolean =>
  view?.reason === "feature_not_in_plan";

/** `true` when a refusal says the logo upload is not available (the module is off). */
export const isUploadsOff = (view: ErrorView | undefined): boolean =>
  view?.reason === "uploads_off";
