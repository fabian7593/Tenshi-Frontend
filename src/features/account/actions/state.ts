import "server-only";
import { can } from "@/lib/session";
import { errorViewOf } from "@/lib/api-error";
import { requireContext } from "@/features/auth/server";
import type { ApiError } from "../dal/api";
import type { AccountState } from "../schemas";

/**
 * Form state for a failed call: rate limit, forbidden and unavailable are told apart; a refusal keeps only its stable
 * codes (`data.reason`, `data.errors`), and the form writes its own text for them. The `info` never leaves the server.
 */
export function stateOf(error: ApiError): AccountState {
  const view = errorViewOf(error);
  if (view.kind === "unavailable") return { error: "unavailable" };
  if (view.kind === "tooMany") return { error: "tooManyRequests" };
  if (view.kind === "forbidden") return { error: "forbidden" };
  return { error: "backend", backend: view };
}

/** The session and context of the action; with `permission`, `null` when the user does not hold it. */
export async function actionContext(permission?: string) {
  const access = await requireContext();
  if (permission !== undefined && !can(access.context, permission)) return null;
  return access;
}

export const text = (value: FormDataEntryValue | null): string =>
  typeof value === "string" ? value : "";
