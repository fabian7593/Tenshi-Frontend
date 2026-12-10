"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { currentCompanySite } from "@/features/site/server";
import { isOAuthProviderName } from "@/lib/config/oauth";
import { clearSessionCookie, writeOAuthPending } from "@/lib/session/write";
import { deleteAccount, linkIdentity, setConsent, unlinkIdentity } from "../dal/privacy";
import { CONSENT_VERSION, consentSchema, deleteAccountSchema, type AccountState } from "../schemas";
import { z } from "zod";
import { actionContext, stateOf, text } from "./state";

/** Grants or revokes one consent (the history stays in the backend). */
export async function setConsentAction(input: {
  type: string;
  granted: boolean;
}): Promise<AccountState> {
  const access = await actionContext();
  const parsed = consentSchema.safeParse(input);
  if (access === null || !parsed.success) return { error: "invalid" };
  const result = await setConsent(access.session, { ...parsed.data, version: CONSENT_VERSION });
  if (!result.ok) return stateOf(result.error);
  revalidatePath("/account/privacy");
  return { ok: true };
}

/**
 * Deletes the account. The email must be typed exactly (checked here, not only in the browser) and the password
 * or the 2FA code proves it is the owner. The last super admin cannot delete itself: the backend says so.
 */
export async function deleteAccountAction(
  _previous: AccountState,
  formData: FormData,
): Promise<AccountState> {
  const access = await actionContext();
  if (access === null) return { error: "forbidden" };
  const parsed = deleteAccountSchema.safeParse({
    confirmation: text(formData.get("confirmation")),
    password: text(formData.get("password")),
    code: text(formData.get("code")),
  });
  if (!parsed.success || parsed.data.confirmation !== access.context.user.email) {
    return { error: "invalid" };
  }
  const { password, code } = parsed.data;
  if (password === "" && code === "") return { error: "invalid" };
  const result = await deleteAccount(access.session, password === "" ? { code } : { password });
  if (!result.ok) return stateOf(result.error);
  await clearSessionCookie();
  return redirect("/sign-in");
}

const providerSchema = z.string().refine(isOAuthProviderName);

/**
 * Starts linking a provider: the browser goes to the page of the provider. The mark tells the callback that a link was
 * started here, so a refusal of the provider comes back to this account's page and not to the sign-in.
 */
export async function linkIdentityAction(provider: string): Promise<AccountState> {
  const access = await actionContext();
  const parsed = providerSchema.safeParse(provider);
  if (access === null || !parsed.success) return { error: "invalid" };
  // A provider sends people back only to the main address, so nobody links one from the own domain of a company
  if ((await currentCompanySite()) !== null) return { error: "forbidden" };
  const result = await linkIdentity(access.session, parsed.data);
  if (!result.ok) return stateOf(result.error);
  await writeOAuthPending({ kind: "link" });
  return redirect(result.value);
}

export async function unlinkIdentityAction(provider: string): Promise<AccountState> {
  const access = await actionContext();
  const parsed = providerSchema.safeParse(provider);
  if (access === null || !parsed.success) return { error: "invalid" };
  const result = await unlinkIdentity(access.session, parsed.data);
  if (!result.ok) return stateOf(result.error);
  revalidatePath("/account/connected");
  return { ok: true };
}
