import { z } from "zod";
import type { ErrorView } from "@/lib/api-error";
import { REASON_MAX, REASON_MIN } from "./console-rules";
import type { InvitationDelivery } from "./invitations-rules";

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

/**
 * Result of an action on the people of the company (change a role, remove, hand over, invite, send again, cancel): done,
 * or the codes of what failed. An invitation that was made or sent again also carries its link, shown once.
 */
export interface MemberState {
  ok?: true;
  view?: ErrorView;
  delivery?: InvitationDelivery;
}

/** Result of an action on a role of the company (save, go back to the template, delete): done, or the codes of what failed. */
export interface RoleState {
  ok?: true;
  view?: ErrorView;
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

/**
 * Checks the reason typed in a dialog of the console (suspend, enter as support): 3 to 500 characters once trimmed.
 * The error is already an `ErrorView` of the field `reason`.
 */
export function readReason(
  value: FormDataEntryValue | null,
): { ok: true; reason: string } | { ok: false; view: ErrorView } {
  const reason = typeof value === "string" ? value.trim() : "";
  const refuse = (code: "required" | "too_short" | "too_long", params?: Record<string, number>) =>
    ({
      ok: false,
      view: {
        kind: "refused",
        issues: [{ field: "reason", code, ...(params === undefined ? {} : { params }) }],
      },
    }) as const;
  if (reason === "") return refuse("required");
  if (reason.length < REASON_MIN) return refuse("too_short", { min: REASON_MIN });
  if (reason.length > REASON_MAX) return refuse("too_long", { max: REASON_MAX });
  return { ok: true, reason };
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
