import "server-only";
import { z } from "zod";
import { languageHeader } from "@/lib/i18n/backend-language";
import { logoSrc } from "@/lib/design/brand";
import { envelope, tenshi, type ApiError, type HttpMethod, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import { domainViewOf } from "../domain-rules";
import { brandingWire, type BrandingView } from "../schemas";

/** The calls of the brand of one company (`/organization/branding`). */

const wireData = envelope(brandingWire);

/** With the language of the page: the answer names the plan of the company. */
async function call(
  session: SessionData,
  method: HttpMethod,
  path: string,
  options: { body?: unknown } = {},
) {
  return tenshi().request({
    method,
    path,
    accessToken: session.at,
    body: options.body,
    headers: await languageHeader(),
    schema: wireData,
  });
}

function viewOf(wire: z.output<typeof brandingWire>): BrandingView {
  return {
    mode: wire.mode,
    level: wire.level,
    plan: wire.plan_name?.trim() || null,
    hasFeature: wire.features.branding,
    hasWhiteLabel: wire.features.white_label,
    displayName: wire.display_name ?? "",
    accent: wire.accent_color ?? null,
    hidePoweredBy: wire.hide_powered_by === true,
    slug: wire.slug ?? null,
    logo:
      wire.logo === null || wire.logo === undefined
        ? null
        : { src: logoSrc(wire.logo.url) ?? "", width: wire.logo.width, height: wire.logo.height },
    uploadsAvailable: wire.logo_uploads_available === true,
    domain: domainViewOf(wire.custom_domain),
    limits: {
      logoMaxBytes: wire.limits.logo.max_bytes,
      logoMinPixels: wire.limits.logo.min_pixels,
      logoMaxPixels: wire.limits.logo.max_pixels,
      logoTypes: wire.limits.logo.content_types,
      slugMin: wire.limits.slug.min_length,
      slugMax: wire.limits.slug.max_length,
      slugWaitDays: wire.limits.slug.wait_days,
    },
  };
}

function viewResult(result: Awaited<ReturnType<typeof call>>): Result<BrandingView, ApiError> {
  if (!result.ok) return result;
  return { ok: true, value: viewOf(result.value.data) };
}

/** `GET /organization/branding`: what applies to the company, with the limits and the plan. */
export async function getBranding(session: SessionData): Promise<Result<BrandingView, ApiError>> {
  return viewResult(await call(session, "GET", "/organization/branding"));
}

export interface BrandingChange {
  displayName?: string | null;
  accentColor?: string | null;
  hidePoweredBy?: boolean;
  slug?: string | null;
}

/** `PUT /organization/branding`: only the fields given change. */
export async function saveBranding(
  session: SessionData,
  change: BrandingChange,
): Promise<Result<BrandingView, ApiError>> {
  const body: Record<string, unknown> = {};
  if (change.displayName !== undefined) body.display_name = change.displayName;
  if (change.accentColor !== undefined) body.accent_color = change.accentColor;
  if (change.hidePoweredBy !== undefined) body.hide_powered_by = change.hidePoweredBy;
  if (change.slug !== undefined) body.slug = change.slug;
  return viewResult(await call(session, "PUT", "/organization/branding", { body }));
}

/** `POST /organization/branding/logo`: the logo is the file of an upload that is complete. */
export async function setLogo(
  session: SessionData,
  uploadId: string,
): Promise<Result<BrandingView, ApiError>> {
  return viewResult(
    await call(session, "POST", "/organization/branding/logo", { body: { upload_id: uploadId } }),
  );
}

/** `DELETE /organization/branding/logo`. */
export async function removeLogo(session: SessionData): Promise<Result<BrandingView, ApiError>> {
  return viewResult(await call(session, "DELETE", "/organization/branding/logo"));
}

const TUS = { "tus-resumable": "1.0.0" } as const;
const tusDone = z.object({
  status: z.number(),
  location: z.string().nullable(),
  offset: z.string().nullable(),
});

/**
 * Sends a file with the resumable upload protocol (`POST /uploads/files` makes the upload, `PATCH` sends the bytes in
 * one part) and answers its id. The file is small (a logo, at most 512 KB), so there is nothing to resume.
 */
export async function sendLogoFile(
  session: SessionData,
  file: { name: string; type: string; bytes: Uint8Array },
): Promise<Result<string, ApiError>> {
  const label = (value: string) => Buffer.from(value, "utf8").toString("base64");
  const created = await tenshi().request({
    method: "POST",
    path: "/uploads/files",
    accessToken: session.at,
    headersOnly: true,
    headers: {
      ...TUS,
      "upload-length": String(file.bytes.byteLength),
      "upload-metadata": `filename ${label(file.name)},filetype ${label(file.type)}`,
    },
  });
  if (!created.ok) return created;
  const id = tusDone.safeParse(created.value).data?.location?.split("/").pop() ?? "";
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(id)) {
    return {
      ok: false,
      error: {
        kind: "invalid_response",
        requestId: "",
        message: "the upload has no id",
        status: 201,
      },
    };
  }
  const sent = await tenshi().request({
    method: "PATCH",
    path: `/uploads/files/${id}`,
    accessToken: session.at,
    headersOnly: true,
    rawBody: file.bytes,
    headers: {
      ...TUS,
      "content-type": "application/offset+octet-stream",
      "upload-offset": "0",
    },
  });
  return sent.ok ? { ok: true, value: id } : sent;
}
