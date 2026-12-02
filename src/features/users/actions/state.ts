import "server-only";
import { z } from "zod";
import { can } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import type { ApiError } from "../dal/users";
import type { UsersState } from "../schemas";

const info = z.object({ info: z.string().min(1).max(300) });

/** Form state for a failed call. A 4xx refusal keeps the text of the backend (it says why: level, role, last admin). */
export function stateOf(error: ApiError): UsersState {
  if (error.kind !== "http") return { error: "unavailable" };
  if (error.status === 429) return { error: "tooManyRequests" };
  if (error.status === 404) return { error: "notFound" };
  if (error.status >= 500) return { error: "unavailable" };
  const parsed = info.safeParse(error.body);
  return {
    error: error.status === 403 ? "forbidden" : "backend",
    backendMessage: parsed.success ? parsed.data.info : undefined,
  };
}

/** Session and context of the action, or `null` when the user does not hold the permission. */
export async function allowed(permission: string) {
  const access = await requireContext();
  return can(access.context, permission) ? access : null;
}

export const text = (value: FormDataEntryValue | null): string =>
  typeof value === "string" ? value : "";
