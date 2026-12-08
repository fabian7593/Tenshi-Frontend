"use server";

import { revalidatePath } from "next/cache";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { can } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { getBranding, removeLogo, saveBranding, type BrandingChange } from "./dal/branding";
import { readAccent, readOptional, slugIssue } from "./rules";
import type { BrandState } from "./schemas";

const NO_PERMISSION: ErrorView = { kind: "forbidden" };
const NAME_MAX = 150;

const invalid = (field: string, code: "invalid" | "too_long", max?: number): BrandState => ({
  view: {
    kind: "refused",
    issues: [{ field, code, ...(max === undefined ? {} : { params: { max } }) }],
  },
});

/**
 * Saves the name, the color and (with white label) the address and "powered by" of the company. The person is checked
 * here (a hidden button is only comfort) and the backend decides again: a color without the contrast comes back as
 * `low_contrast` with one detail per theme, an address taken as `slug_taken` or `slug_retired`.
 */
export async function saveBrandAction(_previous: BrandState, data: FormData): Promise<BrandState> {
  const { session, context } = await requireContext();
  if (!can(context, "organization.update")) return { view: NO_PERMISSION };
  const current = await getBranding(session);
  if (!current.ok) return { view: errorViewOf(current.error) };
  const brand = current.value;
  const name = readOptional(data.get("display_name"), NAME_MAX);
  if (name === false) return invalid("display_name", "too_long", NAME_MAX);
  const accent = readAccent(data.get("accent_color"));
  if (accent === undefined) return invalid("accent_color", "invalid");
  const change: BrandingChange = { displayName: name, accentColor: accent };
  if (brand.level === "white_label") {
    const slug = readOptional(data.get("slug"), 200);
    if (slug === false) return invalid("slug", "too_long", brand.limits.slugMax);
    const issue = slug === null ? null : slugIssue(slug, brand.limits);
    if (issue !== null) return { view: issue };
    change.slug = slug;
    change.hidePoweredBy = data.get("hide_powered_by") === "on";
  }
  const saved = await saveBranding(session, change);
  if (!saved.ok) return { view: errorViewOf(saved.error) };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Removes the logo (`DELETE /organization/branding/logo`). */
export async function removeLogoAction(): Promise<BrandState> {
  const { session, context } = await requireContext();
  if (!can(context, "organization.update")) return { view: NO_PERMISSION };
  const result = await removeLogo(session);
  if (!result.ok) return { view: errorViewOf(result.error) };
  revalidatePath("/", "layout");
  return { ok: true };
}
