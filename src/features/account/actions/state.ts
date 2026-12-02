import "server-only";
import { can } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { infoOf, type ApiError } from "../dal/api";
import type { AccountState } from "../schemas";

/** Form state for a failed call: rate limit, forbidden and unavailable are told apart; a refusal keeps its message. */
export function stateOf(error: ApiError): AccountState {
  if (error.kind !== "http") return { error: "unavailable" };
  if (error.status === 429) return { error: "tooManyRequests" };
  if (error.status === 403) return { error: "forbidden" };
  if (error.status >= 500) return { error: "unavailable" };
  return { error: "backend", backendMessage: infoOf(error) ?? undefined };
}

/** The session and context of the action; with `permission`, `null` when the user does not hold it. */
export async function actionContext(permission?: string) {
  const access = await requireContext();
  if (permission !== undefined && !can(access.context, permission)) return null;
  return access;
}

export const text = (value: FormDataEntryValue | null): string =>
  typeof value === "string" ? value : "";
