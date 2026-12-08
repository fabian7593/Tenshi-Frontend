import "server-only";
import { revalidatePath } from "next/cache";
import { errorViewOf } from "@/lib/api-error";
import { LOGO_FILE } from "@/lib/design/brand";
import { loadSessionContext } from "@/features/auth/server";
import { can } from "@/lib/session";
import { getConfig } from "@/lib/config/server";
import { guardRouteHandler } from "@/lib/security/origin";
import { readSession } from "@/lib/session/server";
import { sendLogoFile, setLogo } from "./dal/branding";
import { getLogoFile } from "./dal/public";
import { LOGO_ROUTE_CEILING } from "./rules";

/**
 * The two answers of the brand that are not a page and not an action: the upload of the logo (a file, so it cannot go
 * through an action) and the logo itself (bytes of an image, public, served from this web so the page keeps
 * `img-src 'self'`). The logo goes up through the web so the token never reaches the browser.
 */

const status = (code: number): Response => new Response(null, { status: code });

/** `POST /org/brand/logo`: one file in the field `file` (multipart). The backend judges the type, size and pixels. */
export async function handleLogoUpload(request: Request): Promise<Response> {
  const config = getConfig();
  const refused = guardRouteHandler(request, {
    expectedOrigin: config.origin,
    production: config.production,
  });
  if (refused !== null) return refused;
  const session = await readSession();
  if (session === null) return status(401);
  // The size is checked before the body is read; a body without its length (chunked) could be read without a limit
  const rawLength = request.headers.get("content-length");
  const declared = rawLength === null ? Number.NaN : Number(rawLength);
  if (!Number.isSafeInteger(declared) || declared < 0) return status(411);
  if (declared > LOGO_ROUTE_CEILING + 64 * 1024) return status(413);
  const context = await loadSessionContext(session);
  if (!context.ok) return status(503);
  if (!can(context.value, "organization.update")) return status(403);
  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get("file");
  } catch {
    return status(400);
  }
  if (!(file instanceof File) || file.size > LOGO_ROUTE_CEILING) return status(400);
  const sent = await sendLogoFile(session, {
    name: "logo",
    type: file.type,
    bytes: new Uint8Array(await file.arrayBuffer()),
  });
  const result = sent.ok ? await setLogo(session, sent.value) : sent;
  if (result.ok) {
    revalidatePath("/", "layout");
    return Response.json({ ok: true });
  }
  if (result.error.kind !== "http") return status(503);
  return Response.json({ view: errorViewOf(result.error) }, { status: result.error.status });
}

const IMAGE_TYPES = new Map([
  ["png", "image/png"],
  ["jpg", "image/jpeg"],
  ["jpeg", "image/jpeg"],
  ["webp", "image/webp"],
]);

/** `GET /brand/logo/{file}`: the bytes of a logo, for anyone (the sign-in page of a company shows it). */
export async function handleLogoFile(rawFile: string): Promise<Response> {
  if (!LOGO_FILE.test(rawFile)) return status(404);
  const type = IMAGE_TYPES.get(rawFile.split(".").pop() ?? "");
  if (type === undefined) return status(404);
  const result = await getLogoFile(rawFile);
  if (!result.ok) {
    if (result.error.kind === "http") return status(result.error.status === 404 ? 404 : 502);
    return status(503);
  }
  return new Response(new Uint8Array(result.value.bytes), {
    headers: {
      "content-type": type,
      "cache-control": "public, max-age=300",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'",
    },
  });
}
