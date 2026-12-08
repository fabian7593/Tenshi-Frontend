/**
 * The receipt of a payment made by hand (`POST /me/payments/:id/proof`). The backend accepts one file per call: PNG, JPEG,
 * WEBP or PDF, up to `PAYMENTS.PROOF_MAX_MB` (5 MB by default). The web checks the same limits before it sends (comfort:
 * the backend decides), shows what it refused in words, and keeps the file in the browser so a failed upload can be tried
 * again without choosing it again.
 */

export const PROOF_TYPES = ["image/png", "image/jpeg", "image/webp", "application/pdf"] as const;
/** The `accept` of the file input. */
export const PROOF_ACCEPT =
  ".png,.jpg,.jpeg,.webp,.pdf,image/png,image/jpeg,image/webp,application/pdf";
/** 5 MB: the default of the backend. A project that raises its limit is not refused by the backend, only by this check. */
export const PROOF_MAX_BYTES = 5 * 1024 * 1024;

export type ProofProblem = "empty" | "type" | "size";

export function proofProblemOf(file: { type: string; size: number }): ProofProblem | null {
  if (file.size <= 0) return "empty";
  if (!(PROOF_TYPES as readonly string[]).includes(file.type)) return "type";
  if (file.size > PROOF_MAX_BYTES) return "size";
  return null;
}

/** Can a preview picture be drawn (an image: a PDF has none). */
export const hasPreview = (type: string): boolean => type.startsWith("image/");

/** How the upload ended, as the screen needs it. */
export type ProofResult =
  | { ok: true }
  | {
      ok: false;
      reason: "type" | "size" | "closed" | "forbidden" | "tooMany" | "network" | "other";
    };

/** The reason a refused upload shows, from the status of the answer of the web. */
export function proofFailureOf(status: number): Extract<ProofResult, { ok: false }>["reason"] {
  if (status === 400 || status === 413 || status === 415) return status === 413 ? "size" : "type";
  if (status === 403) return "forbidden";
  if (status === 404 || status === 409) return "closed";
  if (status === 429) return "tooMany";
  return "other";
}

/** The text of a size ("1.2 MB"). */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${String(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
