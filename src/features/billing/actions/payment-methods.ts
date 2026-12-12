"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { requireContext } from "@/features/auth/server";
import { canManageBilling } from "../access";
import { METHOD_RETURN_KEYS, returnParamsOf } from "../return-rules";
import {
  confirmAddMethod,
  removeMethod,
  setMethodRole,
  startAddMethod,
  type AddStart,
} from "../dal/payment-methods";
import type { SavedMethodView } from "../payment-method-rules";

/**
 * The saved payment methods (`/me/payment_methods`): only the people who manage the billing; the backend checks again and
 * decides every rule (the principal of a renewing subscription stays until another one is the principal).
 */

export type MethodActionState<T> = { ok: true; value: T } | { ok: false; view: ErrorView };

const FORBIDDEN = { ok: false, view: { kind: "forbidden" } } as const;
const PROVIDER = /^[a-z][a-z0-9_-]{0,39}$/;
const isId = (id: unknown): id is number =>
  typeof id === "number" && Number.isSafeInteger(id) && id > 0;
const ROLES = new Set(["principal", "backup", null]);

const PAGE = "/billing/payment-methods";

/** Starts saving a method with a provider: what its element or page needs. Nothing is saved until it is confirmed. */
export async function startAddMethodAction(
  provider: unknown,
): Promise<MethodActionState<AddStart>> {
  const { session, context } = await requireContext();
  if (!canManageBilling(context)) return FORBIDDEN;
  if (typeof provider !== "string" || !PROVIDER.test(provider))
    return { ok: false, view: { kind: "refused" } };
  const result = await startAddMethod(session, provider, randomUUID());
  return result.ok
    ? { ok: true, value: result.value }
    : { ok: false, view: errorViewOf(result.error) };
}

/** Asks the backend to read the provider and keep the method; it can be called again. */
export async function confirmAddMethodAction(
  id: unknown,
  returned: unknown,
): Promise<MethodActionState<SavedMethodView>> {
  const { session, context } = await requireContext();
  if (!canManageBilling(context)) return FORBIDDEN;
  if (!isId(id)) return { ok: false, view: { kind: "refused" } };
  // Only the known keys of the provider's way back, each one short text: anything else is dropped
  const query =
    typeof returned === "object" && returned !== null && !Array.isArray(returned)
      ? (returned as Record<string, string | undefined>)
      : {};
  const result = await confirmAddMethod(session, id, returnParamsOf(query, METHOD_RETURN_KEYS));
  if (!result.ok) return { ok: false, view: errorViewOf(result.error) };
  revalidatePath(PAGE);
  return { ok: true, value: result.value };
}

/** Makes a method the principal or the backup, or a plain one again. */
export async function setMethodRoleAction(
  id: unknown,
  role: unknown,
): Promise<MethodActionState<true>> {
  const { session, context } = await requireContext();
  if (!canManageBilling(context)) return FORBIDDEN;
  if (!isId(id) || !ROLES.has(role as string | null))
    return { ok: false, view: { kind: "refused" } };
  const result = await setMethodRole(session, id, role as "principal" | "backup" | null);
  if (!result.ok) return { ok: false, view: errorViewOf(result.error) };
  revalidatePath(PAGE);
  revalidatePath("/billing");
  return { ok: true, value: true };
}

/** Removes a method (it stays in the audit; it is never charged again). */
export async function removeMethodAction(id: unknown): Promise<MethodActionState<true>> {
  const { session, context } = await requireContext();
  if (!canManageBilling(context)) return FORBIDDEN;
  if (!isId(id)) return { ok: false, view: { kind: "refused" } };
  const result = await removeMethod(session, id);
  if (!result.ok) return { ok: false, view: errorViewOf(result.error) };
  revalidatePath(PAGE);
  revalidatePath("/billing");
  return { ok: true, value: true };
}
