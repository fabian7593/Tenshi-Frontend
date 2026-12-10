"use server";

import { redirect } from "next/navigation";
import { planIntentFrom } from "@/lib/session/plan-intent";
import { clearChallengeCookie, writeChallengeCookie, writePlanIntent } from "@/lib/session/write";
import { safeReturnTo } from "@/lib/security/return-to";
import { reasonOf } from "@/lib/validation";
import { signIn } from "../dal/sign-in";
import { signInSchema, type AuthFormState } from "../schemas";
import { errorState, startSession, visitorIp } from "./session";

/**
 * Sign-in form. Wrong credentials always give the same answer. The backend tells an unconfirmed, locked or suspended
 * account apart only when the password was right (`data.reason`), so that leaks nothing. The email typed is kept. With 2FA on, the challenge is kept in a sealed cookie of five minutes.
 */
export async function signInAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const raw = {
    email: formData.get("email"),
    password: formData.get("password"),
    returnTo: formData.get("returnTo") ?? undefined,
  };
  const typedEmail = typeof raw.email === "string" ? raw.email : undefined;
  const parsed = signInSchema.safeParse(raw);
  if (!parsed.success) return { error: "invalidForm", email: typedEmail };

  const result = await signIn(parsed.data, await visitorIp());
  if (!result.ok) {
    const error = result.error;
    if (error.kind === "http" && error.status !== 429) {
      const reason = reasonOf(error.body);
      if (reason === "account_not_confirmed")
        return { error: "accountNotConfirmed", email: parsed.data.email };
      if (reason === "account_suspended")
        return { error: "accountSuspended", email: parsed.data.email };
      if (reason === "account_locked")
        return {
          error: "accountLocked",
          email: parsed.data.email,
          ...(error.retryAfter === null ? {} : { retryAfter: error.retryAfter }),
        };
    }
    if (error.kind === "http" && error.status === 423)
      return {
        error: "accountLocked",
        email: parsed.data.email,
        ...(error.retryAfter === null ? {} : { retryAfter: error.retryAfter }),
      };
    return { ...errorState(error, "invalidCredentials"), email: parsed.data.email };
  }

  // The plan chosen on the price page waits in a cookie for the screen that subscribes (phase 2b.2)
  const intent = planIntentFrom(formData.get("plan"), formData.get("price"), formData.get("seats"));
  if (intent !== null) await writePlanIntent(intent);
  const returnTo = safeReturnTo(parsed.data.returnTo, "");
  if (result.value.step === "two_factor") {
    await writeChallengeCookie({
      challenge: result.value.challenge,
      returnTo: returnTo === "" ? null : returnTo,
    });
    return redirect("/two-factor");
  }
  await clearChallengeCookie();
  return startSession(result.value.tokens, returnTo === "" ? null : returnTo);
}
