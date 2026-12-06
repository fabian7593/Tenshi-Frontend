"use server";

import { redirect } from "next/navigation";
import { clearChallengeCookie, readChallengeCookie } from "@/lib/session/write";
import { verifyTwoFactor } from "../dal/sign-in";
import { codeSchema, type AuthFormState } from "../schemas";
import { errorState, startSession, visitorIp } from "./session";

/** 2FA code form. The challenge comes from the sealed cookie; a code is never stored. */
export async function verifyCodeAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const challenge = await readChallengeCookie();
  if (challenge === null) return redirect("/sign-in?expired=1");

  const parsed = codeSchema.safeParse({ code: formData.get("code") });
  if (!parsed.success) return { error: "invalidForm" };

  const result = await verifyTwoFactor(
    { challenge: challenge.challenge, code: parsed.data.code },
    await visitorIp(),
  );
  if (!result.ok) {
    // The challenge is single use: after too many wrong codes the backend ends it and the user starts again
    return errorState(result.error, "invalidCode");
  }
  await clearChallengeCookie();
  return startSession(result.value, challenge.returnTo);
}

/** "Use another account": forgets the challenge and goes back to the password step. */
export async function cancelTwoFactorAction(): Promise<void> {
  await clearChallengeCookie();
  redirect("/sign-in");
}
