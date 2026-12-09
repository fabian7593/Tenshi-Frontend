import "server-only";
import { loadBilling, loadSessionContext } from "@/features/auth/server";
import { getConfig } from "@/lib/config/server";
import { guardRouteHandler } from "@/lib/security/origin";
import { readSession } from "@/lib/session/server";
import { canManageBilling } from "./access";
import { getReceiptPdf } from "./dal/receipts";
import { uploadProof } from "./dal/payments";
import { proofLimitsOf, proofProblemOf } from "./proof-rules";

/**
 * The two answers of the billing that are not a page and not an action: the upload of the receipt of a payment made by
 * hand (a file, so it cannot go through an action with a 1 MB body) and the PDF of a receipt (bytes, not JSON). Both go
 * through the web so the token never reaches the browser; the person is checked here and the backend judges again.
 */

const isId = (raw: string): number | null => {
  const id = Number(raw);
  return /^[1-9]\d{0,14}$/.test(raw) && Number.isSafeInteger(id) ? id : null;
};

const status = (code: number): Response => new Response(null, { status: code });

/** `POST /billing/payments/{id}/proof`: one file in the field `file` (multipart). */
export async function handleProofUpload(request: Request, rawId: string): Promise<Response> {
  const config = getConfig();
  const refused = guardRouteHandler(request, {
    expectedOrigin: config.origin,
    production: config.production,
  });
  if (refused !== null) return refused;
  const session = await readSession();
  if (session === null) return status(401);
  const id = isId(rawId);
  if (id === null) return status(404);
  // The size is checked before the body is read (the file plus a little for the multipart frame). A body without its
  // length (chunked) is refused: it could be read into memory without a limit. A browser always sends the length of a form.
  const rawLength = request.headers.get("content-length");
  const declared = rawLength === null ? Number.NaN : Number(rawLength);
  if (!Number.isSafeInteger(declared) || declared < 0) return status(411);
  // What a receipt may be is what the backend announces (`billing.proof_max_bytes`); the defaults when it does not say
  const limits = proofLimitsOf(await loadBilling());
  if (declared > limits.maxBytes + 64 * 1024) return status(413);
  const context = await loadSessionContext(session);
  if (!context.ok) return status(503);
  if (!canManageBilling(context.value)) return status(403);
  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get("file");
  } catch {
    return status(400);
  }
  if (!(file instanceof File)) return status(400);
  const problem = proofProblemOf(file, limits);
  if (problem !== null) return status(problem === "size" ? 413 : 422);
  const result = await uploadProof(session, id, file);
  if (result.ok) return Response.json({ ok: true }, { status: 201 });
  if (result.error.kind === "http") return status(result.error.status);
  return status(503);
}

/** `GET /billing/receipts/{id}/pdf`: the file the backend made, as a download. */
export async function handleReceiptPdf(rawId: string): Promise<Response> {
  const session = await readSession();
  if (session === null) return status(401);
  const id = isId(rawId);
  if (id === null) return status(404);
  const context = await loadSessionContext(session);
  if (!context.ok) return status(503);
  if (!canManageBilling(context.value)) return status(403);
  const result = await getReceiptPdf(session, id);
  if (!result.ok) {
    if (result.error.kind === "http") return status(result.error.status === 404 ? 404 : 502);
    return status(503);
  }
  const { bytes, contentType, disposition } = result.value;
  const copy = new Uint8Array(bytes);
  return new Response(copy, {
    headers: {
      "content-type": contentType.startsWith("application/pdf")
        ? "application/pdf"
        : "application/octet-stream",
      "content-disposition":
        disposition !== null && /^attachment/i.test(disposition)
          ? disposition
          : `attachment; filename="receipt-${String(id)}.pdf"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
