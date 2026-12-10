import { z } from "zod";
import type { ApiError } from "../tenshi/types";

/**
 * What the web keeps from a refused call (specs/110-saas-shapes-and-roles.md, section 11). The API speaks English only
 * and its `info` is for developers: it never reaches the screen. A refusal carries stable codes instead:
 * `data.reason` for a business rule and `data.errors: [{ field, code, params? }]` for a validation. The web writes its
 * own text for each code, in each language. Pure module: the server reads the error, the browser writes the text.
 */

/** Codes of `data.errors` (a closed list of the backend). */
export const FIELD_ERROR_CODES = [
  "required",
  "invalid",
  "too_long",
  "too_short",
  "not_found",
  "out_of_range",
  "format",
  "duplicate",
] as const;
export type FieldErrorCode = (typeof FIELD_ERROR_CODES)[number];

export type IssueParams = Readonly<Record<string, string | number | boolean>>;

/** One wrong field. `field` is a technical name: it is only a key to the label of the web, never shown. */
export interface ApiIssue {
  field: string;
  code: string;
  params?: IssueParams;
}

export type ErrorKind = "refused" | "forbidden" | "notFound" | "tooMany" | "unavailable";

/** Plain data (it crosses from a Server Action to a form): the codes of a failed call and nothing else. */
export interface ErrorView {
  kind: ErrorKind;
  /** Stable code of a business rule (`last_owner`, `seats_limit`...). */
  reason?: string;
  /** The field a rule is about, when the backend says one (`data.field`). */
  field?: string;
  issues?: readonly ApiIssue[];
  /** The numbers a text may use (`limit`, `used`...), taken from `data`. */
  facts?: IssueParams;
  /** `low_contrast` of a brand color: one entry per theme, saying which one failed and why. */
  details?: readonly ThemeDetail[];
}

/** What the backend says about one theme when the accent color of a company does not reach the contrast. */
export interface ThemeDetail {
  theme: string;
  ok: boolean;
  reason: string | null;
}

const scalar = z.union([z.string().max(200), z.number(), z.boolean()]);

/** The texts, numbers and flags of an object. Anything else in it is left out; it never makes the whole answer unreadable. */
function scalarsOf(data: Record<string, unknown>): Record<string, string | number | boolean> {
  return Object.fromEntries(
    Object.entries(data).flatMap(([key, value]) => {
      const parsed = scalar.safeParse(value);
      return parsed.success ? [[key, parsed.data]] : [];
    }),
  );
}

const issueSchema = z.object({
  field: z.string().min(1).max(100),
  code: z.string().min(1).max(40),
  params: z.record(z.string(), z.unknown()).transform(scalarsOf).optional(),
});
const dataSchema = z.object({
  reason: z.string().max(80).optional(),
  field: z.string().max(100).optional(),
  errors: z.array(issueSchema).max(50).optional(),
  details: z
    .array(
      z.object({
        theme: z.string().max(20),
        ok: z.boolean(),
        reason: z.string().max(40).nullish(),
      }),
    )
    .max(10)
    .optional(),
});
const bodySchema = z.object({ data: z.looseObject(dataSchema.shape) });

const LEFT_OUT = new Set(["reason", "field", "errors", "rules", "details"]);

/** The numbers and flags of `data`, minus the codes that have their own place (`seats_limit` brings `limit`, `used`). */
function factsOf(data: Record<string, unknown>): IssueParams | undefined {
  const facts = scalarsOf(
    Object.fromEntries(Object.entries(data).filter(([key]) => !LEFT_OUT.has(key))),
  );
  return Object.keys(facts).length > 0 ? facts : undefined;
}

/**
 * The view of a failed call. A call that never got an answer, or got a 5xx, is `unavailable`; a 429 is `tooMany`; a
 * 403 and a 404 are told apart; any other 4xx is `refused` with the codes the backend sent (possibly none).
 */
export function errorViewOf(error: ApiError): ErrorView {
  if (error.kind !== "http" || error.status >= 500) return { kind: "unavailable" };
  if (error.status === 429) return { kind: "tooMany" };
  const parsed = bodySchema.safeParse(error.body);
  const data = parsed.success ? parsed.data.data : {};
  const view: ErrorView = {
    kind: error.status === 403 ? "forbidden" : error.status === 404 ? "notFound" : "refused",
  };
  if (data.reason !== undefined) view.reason = data.reason;
  if (data.field !== undefined) view.field = data.field;
  if (data.errors !== undefined && data.errors.length > 0) {
    view.issues = data.errors.map((issue) => ({
      field: issue.field,
      code: issue.code,
      ...(issue.params === undefined ? {} : { params: issue.params }),
    }));
  }
  const facts = factsOf(data);
  if (facts !== undefined) view.facts = facts;
  if (data.details !== undefined) {
    view.details = data.details.map((item) => ({
      theme: item.theme,
      ok: item.ok,
      reason: item.reason ?? null,
    }));
  }
  return view;
}

/** The stable code of a business rule that refused the call, or null. */
export const reasonOfError = (error: ApiError): string | null =>
  error.kind === "http" ? (errorViewOf(error).reason ?? null) : null;

/** The issues of one field of the form (the backend name of the field). */
export function issuesOf(view: ErrorView | undefined, field: string): readonly ApiIssue[] {
  return view?.issues?.filter((issue) => issue.field === field) ?? [];
}
