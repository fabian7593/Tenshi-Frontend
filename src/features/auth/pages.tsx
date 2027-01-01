import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { legalLinksHere } from "@/features/legal/server";
import { currentCompanySite } from "@/features/site/server";
import { asksForNews, resolveRequiredConsents } from "@/lib/capabilities";
import { oauthErrorCode } from "@/lib/config/oauth";
import { getConfig } from "@/lib/config/server";
import { clientIpFrom } from "@/lib/security/client-ip";
import { safeReturnTo } from "@/lib/security/return-to";
import { planIntentFrom, type PlanIntent } from "@/lib/session/plan-intent";
import { landingPath } from "@/lib/session";
import { readPlanIntent } from "@/lib/session/write";
import { loadPublicPlans } from "@/features/billing/server";
import {
  confirmAccount,
  confirmEmailChange,
  subscriptionState,
  verifyResetToken,
} from "./dal/account";
import { ConsentGate } from "./components/consent-gate";
import { SubscriptionPanel } from "./components/subscription-panel";
import { ForgotPasswordForm } from "./components/forgot-form";
import { LinkResult } from "./components/link-result";
import { RegisterForm, type RegisterChoice } from "./components/register-form";
import { ResetPasswordForm } from "./components/reset-form";
import { loadBilling, loadCapabilities, loadFeatures } from "./dal/features";
import { loadPasswordPolicy } from "./dal/policy";
import { gateAsksForNews } from "./news";
import { requireContext } from "./require-context";

/**
 * `/accept-terms`: where the server sends a person whose consent is missing (see `requireContext`). With nothing missing
 * (they accepted in another tab) it goes on to the page they asked for.
 */
export async function AcceptTermsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { context } = await requireContext();
  const raw = (await searchParams).returnTo;
  // Without a page asked for, everybody goes to their own start page
  const returnTo = safeReturnTo(Array.isArray(raw) ? raw[0] : raw, landingPath(context));
  if (context.consentsMissing.length === 0) return redirect(returnTo);
  return (
    <ConsentGate
      missing={context.consentsMissing}
      links={await legalLinksHere()}
      returnTo={returnTo}
      askNews={await gateAsksForNews(context)}
    />
  );
}

/** `/forgot-password`: only when password recovery is offered and shown. */
export async function ForgotPasswordRoute() {
  if (!(await loadFeatures()).PASSWORD_RECOVERY) notFound();
  return <ForgotPasswordForm />;
}

const ip = async () => clientIpFrom(await headers(), getConfig().trustedProxyHops);

/** `/confirm/[token]`: confirms the account on the server of the web and shows the result. */
export async function ConfirmPage({ token }: { token: string }) {
  const result = await confirmAccount(token, await ip());
  // The plan chosen before the sign-up is still in its cookie: the way to sign in carries it along
  return <LinkResult kind="confirm" ok={result.ok} intent={await readPlanIntent()} />;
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

/**
 * `/register`: the form with the checklist of the password policy of the backend. A visitor who chose a plan on the
 * price page arrives with `?plan=&price=` (and `&seats=`): the plan must be one of the public plans, and the form carries it along.
 */
export async function RegisterPage({
  oauth,
  plan,
  price,
  seats,
}: { oauth?: string; plan?: string; price?: string; seats?: string } = {}) {
  const features = await loadFeatures();
  if (!features.REGISTRATION) notFound();
  // Nobody buys a plan at the own domain of a company: its prices page is not there
  const site = await currentCompanySite();
  const choice = site === null ? await chosenPlan(planIntentFrom(plan, price, seats)) : null;
  const capabilities = await loadCapabilities();
  const consents = resolveRequiredConsents(capabilities);
  return (
    <RegisterForm
      policy={await loadPasswordPolicy(await ip())}
      providers={features.oauthProviders}
      oauthError={oauth === undefined ? undefined : oauthErrorCode(oauth)}
      choice={choice}
      consents={consents}
      legalLinks={consents.length > 0 ? await legalLinksHere() : null}
      // The news are of the application: the own domain of a company does not ask for them
      askNews={site === null && asksForNews(capabilities, features)}
    />
  );
}

/** The plan the visitor chose, with its name, when it is still on the price page; `null` otherwise (it is dropped). */
async function chosenPlan(intent: PlanIntent | null): Promise<RegisterChoice | null> {
  if (intent === null || !(await loadBilling()).available) return null;
  const catalog = await loadPublicPlans();
  const found = catalog.ok
    ? catalog.value.plans.find((plan) => plan.code === intent.plan)
    : undefined;
  return found === undefined ? null : { ...intent, name: found.name };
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
