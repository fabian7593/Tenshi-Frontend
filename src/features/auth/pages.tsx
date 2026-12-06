import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { oauthErrorCode } from "@/lib/config/oauth";
import { getConfig } from "@/lib/config/server";
import { clientIpFrom } from "@/lib/security/client-ip";
import {
  confirmAccount,
  confirmEmailChange,
  subscriptionState,
  verifyResetToken,
} from "./dal/account";
import { SubscriptionPanel } from "./components/subscription-panel";
import { ForgotPasswordForm } from "./components/forgot-form";
import { LinkResult } from "./components/link-result";
import { RegisterForm } from "./components/register-form";
import { ResetPasswordForm } from "./components/reset-form";
import { loadFeatures } from "./dal/features";
import { loadPasswordPolicy } from "./dal/policy";

/** `/forgot-password`: only when password recovery is offered and shown. */
export async function ForgotPasswordRoute() {
  if (!(await loadFeatures()).PASSWORD_RECOVERY) notFound();
  return <ForgotPasswordForm />;
}

const ip = async () => clientIpFrom(await headers(), getConfig().trustedProxyHops);

/** `/confirm/[token]`: confirms the account on the server of the web and shows the result. */
export async function ConfirmPage({ token }: { token: string }) {
  const result = await confirmAccount(token, await ip());
  return <LinkResult kind="confirm" ok={result.ok} />;
}

/** `/reset-password/[token]`: the form of the new password, or "link expired" when the token is no good. */
export async function ResetPasswordPage({ token }: { token: string }) {
  if (!(await loadFeatures()).PASSWORD_RECOVERY) notFound();
  const result = await verifyResetToken(token, await ip());
  return result.ok ? (
    <ResetPasswordForm token={token} policy={await loadPasswordPolicy(await ip())} />
  ) : (
    <LinkResult kind="reset" ok={false} />
  );
}

/** `/register`: the form with the checklist of the password policy of the backend. */
export async function RegisterPage({ oauth }: { oauth?: string } = {}) {
  const features = await loadFeatures();
  if (!features.REGISTRATION) notFound();
  return (
    <RegisterForm
      policy={await loadPasswordPolicy(await ip())}
      providers={features.oauthProviders}
      oauthError={oauth === undefined ? undefined : oauthErrorCode(oauth)}
    />
  );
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
