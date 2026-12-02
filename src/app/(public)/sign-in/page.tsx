import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SignInForm } from "@/features/auth";
import { getConfig } from "@/lib/config/server";
import { safeReturnTo } from "@/lib/security/return-to";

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
  }>;
}) {
  const { returnTo, expired, reset, oauth, emailChanged } = await searchParams;
  const safe = safeReturnTo(returnTo, "");
  return (
    <SignInForm
      returnTo={safe === "" ? undefined : safe}
      notice={{
        expired: expired !== undefined,
        reset: reset !== undefined,
        oauth: oauth !== undefined,
        emailChanged: emailChanged !== undefined,
      }}
      providers={getConfig().oauthProviders}
    />
  );
}
