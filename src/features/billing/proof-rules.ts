/**
 * The receipt of a payment made by hand (`POST /me/payments/:id/proof`). The backend accepts one file per call: PNG, JPEG,
 * WEBP or PDF, up to `PAYMENTS.PROOF_MAX_MB` (5 MB by default). The web checks the same limits before it sends (comfort:
 * the backend decides), shows what it refused in words, and keeps the file in the browser so a failed upload can be tried
 * again without choosing it again.
 */

export const PROOF_TYPES = ["image/png", "image/jpeg", "image/webp", "application/pdf"] as const;
/** What a receipt may be. The backend says its own in `billing.proof_max_bytes` and `billing.proof_types` of `GET /app/capabilities`. */
export interface ProofLimits {
  maxBytes: number;
  types: readonly string[];
}
/** The `accept` of the file input. */
export const PROOF_ACCEPT =
  ".png,.jpg,.jpeg,.webp,.pdf,image/png,image/jpeg,image/webp,application/pdf";
/** 5 MB: the default of the backend, used only when its capabilities do not say (an older backend, or no answer). */
export const PROOF_MAX_BYTES = 5 * 1024 * 1024;
/** The limits of the defaults above. */
export const DEFAULT_PROOF_LIMITS: ProofLimits = { maxBytes: PROOF_MAX_BYTES, types: PROOF_TYPES };

/** The limits the backend announced, with the defaults for whatever it did not say. */
export function proofLimitsOf(billing: {
  proofMaxBytes: number | null;
  proofTypes: readonly string[] | null;
}): ProofLimits {
  const types = billing.proofTypes;
  return {
    maxBytes:
      billing.proofMaxBytes !== null && billing.proofMaxBytes > 0
        ? billing.proofMaxBytes
        : PROOF_MAX_BYTES,
    types: types !== null && types.length > 0 ? types : PROOF_TYPES,
  };
}

/** The `accept` of the file input for the types of `limits`. */
export function proofAcceptOf(limits: ProofLimits): string {
  const extension = (type: string) =>
    ({
      "image/png": ".png",
      "image/jpeg": ".jpg,.jpeg",
      "image/webp": ".webp",
      "application/pdf": ".pdf",
    })[type];
  return [
    ...limits.types.map(extension).filter((value) => value !== undefined),
    ...limits.types,
  ].join(",");
}

export type ProofProblem = "empty" | "type" | "size";

export function proofProblemOf(
  file: { type: string; size: number },
  limits: ProofLimits = DEFAULT_PROOF_LIMITS,
): ProofProblem | null {
  if (file.size <= 0) return "empty";
  if (!limits.types.includes(file.type)) return "type";
  if (file.size > limits.maxBytes) return "size";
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
