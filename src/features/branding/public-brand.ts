import "server-only";
import { publicBranding, type PublicBrand } from "./dal/public";
import { SLUG_FORMAT } from "./schemas";

/**
 * The brand of a sign-in address, or `null` for every address that has none: a text that cannot be a slug is not even
 * asked, and an unknown, closed or not white-label slug (the backend answers the same 404) shows the normal sign-in.
 */
export async function publicBrandOf(slug: string): Promise<PublicBrand | null> {
  if (slug.length > 60 || !SLUG_FORMAT.test(slug)) return null;
  const result = await publicBranding(slug);
  return result.ok ? result.value : null;
}
