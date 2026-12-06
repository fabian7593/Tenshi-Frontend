import { z } from "zod";
import type { ErrorView } from "@/lib/api-error";

/** Name of a company: 1 to 150 characters (`OrganizationInput.name`). */
export const COMPANY_NAME_MAX = 150;
export const companyNameSchema = z.string().trim().min(1).max(COMPANY_NAME_MAX);

/**
 * Result of a company form: nothing yet, done, or the codes of what failed (the form writes its own text for them;
 * the `info` of the backend never gets here).
 */
export interface CompanyState {
  ok?: true;
  view?: ErrorView;
  /** A closing was scheduled: the last paid day (ISO date), when the backend says one. */
  closesAt?: string | null;
}

/** A failed check of our own, in the same shape as a refusal of the backend, so one translator writes the text. */
export function nameIssue(code: "required" | "too_long"): ErrorView {
  return {
    kind: "refused",
    issues: [
      {
        field: "name",
        code,
        ...(code === "too_long" ? { params: { max: COMPANY_NAME_MAX } } : {}),
      },
    ],
  };
}

/** Checks the name typed in a form; the error is already an `ErrorView`. */
export function readCompanyName(
  value: FormDataEntryValue | null,
): { ok: true; name: string } | { ok: false; view: ErrorView } {
  const raw = typeof value === "string" ? value : "";
  const parsed = companyNameSchema.safeParse(raw);
  if (parsed.success) return { ok: true, name: parsed.data };
  return { ok: false, view: nameIssue(raw.trim() === "" ? "required" : "too_long") };
}
