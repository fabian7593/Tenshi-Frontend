import "server-only";
import { loadSessionContext } from "@/features/auth/server";
import { can } from "@/lib/session";
import type { SessionData } from "@/lib/session/payload";
import { readSession } from "@/lib/session/server";
import { getAdminProofFile, getAdminReceiptPdf } from "./dal/payments-admin";
import { PROOF_TYPES } from "./proof-rules";
import { PAYMENT_PERMISSIONS } from "./payments-admin-rules";

/**
 * The two files of a payment that the platform opens: the receipt a customer uploaded for a transfer (an image or a PDF)
 * and the PDF of the receipt of the payment. Both go through the web so the token never reaches the browser; the person
 * is checked here (`payment.get_by_id`) and the backend judges again. Nothing is kept: every answer is `no-store`.
 */

const isId = (raw: string): number | null => {
  const id = Number(raw);
  return /^[1-9]\d{0,14}$/.test(raw) && Number.isSafeInteger(id) ? id : null;
};

const status = (code: number): Response => new Response(null, { status: code });

/** The person may read payments: the session is valid and holds `payment.get_by_id`. */
async function reader(): Promise<
  { error: Response; session?: undefined } | { error?: undefined; session: SessionData }
> {
  const session = await readSession();
  if (session === null) return { error: status(401) };
  const context = await loadSessionContext(session);
  if (!context.ok) return { error: status(503) };
  if (!can(context.value, PAYMENT_PERMISSIONS.readOne)) return { error: status(403) };
  return { session };
}

const headers = (type: string, disposition: string): HeadersInit => ({
  "content-type": type,
  "content-disposition": disposition,
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff",
});

/** `GET /platform/payments/{id}/proofs/{proofId}`: the file of a receipt, shown in the page or in a tab. */
export async function handleAdminProof(rawId: string, rawProof: string): Promise<Response> {
  const door = await reader();
  if (door.error !== undefined) return door.error;
  const id = isId(rawId);
  const proofId = isId(rawProof);
  if (id === null || proofId === null) return status(404);
  const result = await getAdminProofFile(door.session, id, proofId);
  if (!result.ok) {
    if (result.error.kind === "http") return status(result.error.status === 404 ? 404 : 502);
    return status(503);
  }
  const { bytes, contentType } = result.value;
  const type = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  const known = (PROOF_TYPES as readonly string[]).includes(type);
  return new Response(new Uint8Array(bytes), {
    headers: known
      ? headers(type, "inline")
      : headers("application/octet-stream", 'attachment; filename="receipt"'),
  });
}

/** `GET /platform/payments/{id}/receipt`: the PDF the backend made for the receipt of the payment, as a download. */
export async function handleAdminReceiptPdf(rawId: string): Promise<Response> {
  const door = await reader();
  if (door.error !== undefined) return door.error;
  const id = isId(rawId);
  if (id === null) return status(404);
  const result = await getAdminReceiptPdf(door.session, id);
  if (!result.ok) {
    if (result.error.kind === "http") return status(result.error.status === 404 ? 404 : 502);
    return status(503);
  }
  const { bytes, contentType, disposition } = result.value;
  return new Response(new Uint8Array(bytes), {
    headers: headers(
      contentType.startsWith("application/pdf") ? "application/pdf" : "application/octet-stream",
      disposition !== null && /^attachment/i.test(disposition)
        ? disposition
        : `attachment; filename="receipt-${String(id)}.pdf"`,
    ),
  });
}
