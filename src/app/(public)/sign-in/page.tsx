import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SignInForm } from "@/features/auth";
import { loadFeatures } from "@/features/auth/server";
import { oauthErrorCode } from "@/lib/config/oauth";
import { safeReturnTo } from "@/lib/security/return-to";
import { planIntentFrom } from "@/lib/session/plan-intent";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("common"))("signIn") };
}

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{
    returnTo?: string;
    expired?: string;
    reset?: string;
    oauth?: string;
    emailChanged?: string;
    left?: string;
    transferred?: string;
    support?: string;
    plan?: string;
    price?: string;
  }>;
}) {
  const { returnTo, expired, reset, oauth, emailChanged, left, transferred, support, plan, price } =
    await searchParams;
  const safe = safeReturnTo(returnTo, "");
  const features = await loadFeatures();
  return (
    <SignInForm
      returnTo={safe === "" ? undefined : safe}
      notice={{
        expired: expired !== undefined,
        reset: reset !== undefined,
        oauth: oauth === undefined ? undefined : oauthErrorCode(oauth),
        emailChanged: emailChanged !== undefined,
        left: left !== undefined,
        transferred: transferred !== undefined,
        support:
          support === "ended" ||
          support === "suspended" ||
          support === "closed" ||
          support === "paused"
            ? support
            : undefined,
      }}
      plan={planIntentFrom(plan, price)}
      providers={features.oauthProviders}
      registration={features.REGISTRATION}
      passwordRecovery={features.PASSWORD_RECOVERY}
    />
  );
}
