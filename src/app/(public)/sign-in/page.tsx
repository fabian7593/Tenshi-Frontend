import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SignInForm } from "@/features/auth";
import { loadFeatures } from "@/features/auth/server";
import { currentCompanySite } from "@/features/site/server";
import { oauthErrorCode } from "@/lib/config/oauth";
import { safeReturnTo } from "@/lib/security/return-to";
import { isSessionEndNotice } from "@/lib/session/payload";
import { planIntentFrom } from "@/lib/session/plan-intent";
import { publicPage } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const title = (await getTranslations("common"))("signIn");
  // At the own domain of a company nothing is for the search engines: it is the door of its people
  return (await currentCompanySite()) === null
    ? publicPage(title, (await getTranslations("auth.signIn"))("metaDescription"))
    : { title };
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
    ended?: string;
    access?: string;
    plan?: string;
    price?: string;
    seats?: string;
  }>;
}) {
  const query = await searchParams;
  const { returnTo, expired, reset, oauth, emailChanged, left, transferred, support } = query;
  const safe = safeReturnTo(returnTo, "");
  const [features, site] = await Promise.all([loadFeatures(), currentCompanySite()]);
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
        ended: isSessionEndNotice(query.ended) ? query.ended : undefined,
        support:
          support === "ended" ||
          support === "suspended" ||
          support === "closed" ||
          support === "paused"
            ? support
            : undefined,
        // Only at the own domain of a company: a link with the word in it says nothing at the main address
        access:
          site === null
            ? undefined
            : query.access === "none"
              ? { kind: "none", company: site.brand.displayName }
              : query.access === "retry"
                ? { kind: "retry" }
                : undefined,
      }}
      plan={planIntentFrom(query.plan, query.price, query.seats)}
      providers={features.oauthProviders}
      registration={features.REGISTRATION}
      passwordRecovery={features.PASSWORD_RECOVERY}
    />
  );
}
