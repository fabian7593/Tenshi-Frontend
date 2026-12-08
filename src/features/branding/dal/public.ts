import "server-only";
import { z } from "zod";
import { logoSrc } from "@/lib/design/brand";
import { envelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";

/** The public calls of the brand: no session, only the key of the web. */

const appliedWire = envelope(
  z.object({
    display_name: z.string().max(200),
    logo_url: z.string().max(300).nullable(),
    accent_color: z.string().max(9).nullable(),
    hide_powered_by: z.boolean(),
  }),
);

export interface PublicBrand {
  displayName: string;
  logoSrc: string | null;
  accent: string | null;
  hidePoweredBy: boolean;
}

/**
 * `GET /organization/branding/public?slug=`: the brand a company shows on its own sign-in page. An unknown, closed or
 * not white-label slug all answer the same 404, so the caller shows the normal sign-in and says nothing about why.
 */
export async function publicBranding(slug: string): Promise<Result<PublicBrand, ApiError>> {
  const result = await tenshi().request({
    path: "/organization/branding/public",
    query: { slug },
    schema: appliedWire,
  });
  if (!result.ok) return result;
  const data = result.value.data;
  return {
    ok: true,
    value: {
      displayName: data.display_name,
      logoSrc: logoSrc(data.logo_url),
      accent: data.accent_color,
      hidePoweredBy: data.hide_powered_by,
    },
  };
}

/** `GET /organization/branding/logo_file/{file}`: the bytes of a logo (public). */
export async function getLogoFile(
  file: string,
): Promise<Result<{ bytes: Uint8Array; contentType: string }, ApiError>> {
  const result = await tenshi().request({
    path: `/organization/branding/logo_file/${encodeURIComponent(file)}`,
    binary: true,
  });
  if (!result.ok) return result;
  const value = result.value as { bytes: Uint8Array; contentType: string };
  return { ok: true, value: { bytes: value.bytes, contentType: value.contentType } };
}
