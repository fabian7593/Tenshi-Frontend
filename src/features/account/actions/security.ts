"use server";

import { revalidatePath } from "next/cache";
import QRCode from "qrcode";
import { fieldErrorsOf } from "@/lib/validation";
import { confirmTwoFactor, disableTwoFactor, startTwoFactor } from "../dal/security";
import { codeOnlySchema, disableTwoFactorSchema, type AccountState } from "../schemas";
import { actionContext, stateOf, text } from "./state";

/** Step 1 of the 2FA setup: the secret as a QR (drawn here, on the server) and as a key to type by hand. */
export async function startTwoFactorAction(): Promise<AccountState> {
  const access = await actionContext();
  if (access === null) return { error: "forbidden" };
  const started = await startTwoFactor(access.session);
  if (!started.ok) return stateOf(started.error);
  const svg = await QRCode.toString(started.value.uri, { type: "svg", margin: 1, width: 224 });
  return {
    ok: true,
    setup: {
      qr: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,
      secret: started.value.secret,
    },
  };
}

/** Step 2: the first code of the app turns 2FA on and returns the recovery codes (shown once). */
export async function confirmTwoFactorAction(
  _previous: AccountState,
  formData: FormData,
): Promise<AccountState> {
  const access = await actionContext();
  if (access === null) return { error: "forbidden" };
  const parsed = codeOnlySchema.safeParse({ code: text(formData.get("code")) });
  if (!parsed.success) return { fields: fieldErrorsOf(parsed.error) };
  const result = await confirmTwoFactor(access.session, parsed.data.code);
  if (!result.ok) return stateOf(result.error);
  revalidatePath("/account/security");
  return { ok: true, recoveryCodes: result.value };
}

/** Turns 2FA off: needs the password and a valid code. */
export async function disableTwoFactorAction(
  _previous: AccountState,
  formData: FormData,
): Promise<AccountState> {
  const access = await actionContext();
  if (access === null) return { error: "forbidden" };
  const parsed = disableTwoFactorSchema.safeParse({
    password: text(formData.get("password")),
    code: text(formData.get("code")),
  });
  if (!parsed.success) return { fields: fieldErrorsOf(parsed.error) };
  const result = await disableTwoFactor(access.session, parsed.data);
  if (!result.ok) {
    // The backend answers a wrong password or code with a plain 400/401 and no reason code
    const error = result.error;
    if (error.kind === "http" && (error.status === 400 || error.status === 401))
      return { fields: { password: "confirmFailed" } };
    return stateOf(error);
  }
  revalidatePath("/account/security");
  return { ok: true };
}
