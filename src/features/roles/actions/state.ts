import "server-only";
import { can } from "@/lib/session";
import { errorViewOf } from "@/lib/api-error";
import { requireContext } from "@/features/auth/server";
import type { ApiError } from "../dal/roles";
import type { RolesState } from "../schemas";

/** Form state of a failed call; a refusal keeps only its stable codes (the anti-escalation rules say why), never the `info`. */
export function stateOf(error: ApiError): RolesState {
  const view = errorViewOf(error);
  if (view.kind === "unavailable") return { error: "unavailable" };
  if (view.kind === "tooMany") return { error: "tooManyRequests" };
  if (view.kind === "notFound") return { error: "notFound" };
  return { error: view.kind === "forbidden" ? "forbidden" : "backend", backend: view };
}

export async function allowed(permission: string) {
  const access = await requireContext();
  return can(access.context, permission) ? access : null;
}

export const text = (value: FormDataEntryValue | null): string =>
  typeof value === "string" ? value : "";
