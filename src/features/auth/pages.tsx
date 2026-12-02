import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getConfig } from "@/lib/config/server";
import { clientIpFrom } from "@/lib/security/client-ip";
import {
  confirmAccount,
  confirmEmailChange,
  subscriptionState,
  verifyResetToken,
} from "./dal/account";
import { SubscriptionPanel } from "./components/subscription-panel";
import { LinkResult } from "./components/link-result";
import { RegisterForm } from "./components/register-form";
import { ResetPasswordForm } from "./components/reset-form";
import { loadPasswordPolicy } from "./dal/policy";

const ip = async () => clientIpFrom(await headers(), getConfig().trustedProxyHops);

/** `/confirm/[token]`: confirms the account on the server of the web and shows the result. */
export async function ConfirmPage({ token }: { token: string }) {
  const result = await confirmAccount(token, await ip());
  return <LinkResult kind="confirm" ok={result.ok} />;
}

/** `/reset-password/[token]`: the form of the new password, or "link expired" when the token is no good. */
export async function ResetPasswordPage({ token }: { token: string }) {
  const result = await verifyResetToken(token, await ip());
  return result.ok ? (
    <ResetPasswordForm token={token} policy={await loadPasswordPolicy(await ip())} />
  ) : (
    <LinkResult kind="reset" ok={false} />
  );
}

/** `/register`: the form with the checklist of the password policy of the backend. */
export async function RegisterPage() {
  return <RegisterForm policy={await loadPasswordPolicy(await ip())} />;
}

/** `/confirm-email/[token]`: the link sent to the new address finishes the change of email. */
export async function ConfirmEmailPage({ token }: { token: string }) {
  const result = await confirmEmailChange(token, await ip());
  // The change closed every session: the person signs in again with the new address
  if (result.ok) redirect("/sign-in?emailChanged=1");
  return <LinkResult kind="email" ok={false} />;
}

/** `/unsubscribe/[token]`: stop (or resume) the news emails from the link of an email; no sign-in. */
export async function UnsubscribePage({ token }: { token: string }) {
  const state = await subscriptionState(token, await ip());
  if (!state.ok) return <LinkResult kind="subscription" ok={false} />;
  return <SubscriptionPanel token={token} subscribed={state.value === "ok"} />;
}
