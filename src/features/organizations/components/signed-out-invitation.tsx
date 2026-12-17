import { MailOpen } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { Button, InlineAlert } from "@/components/ui";
import type { OAuthErrorCode } from "@/lib/config/oauth";
import { OAuthButtons } from "@/features/auth";

/**
 * The invitation of a person who is not signed in yet: the link of the email kept its token, and now they sign in (or
 * create the account) with the same email to join. The buttons of the providers bring them back to this page.
 */
export function SignedOutInvitation({
  providers,
  registration,
  oauthError,
}: {
  providers: readonly string[];
  registration: boolean;
  oauthError?: OAuthErrorCode | "generic";
}) {
  const t = useTranslations("organizations.invitation");
  const auth = useTranslations("auth");
  return (
    <div className="mx-auto flex w-full max-w-[400px] flex-col gap-5">
      <div className="flex items-start gap-3">
        <MailOpen className="mt-1 size-6 shrink-0 text-accent" aria-hidden="true" />
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-[26px] font-semibold">{t("title")}</h1>
          <p className="text-[15px] text-muted">{t("signedOutBody")}</p>
        </div>
      </div>
      {oauthError === undefined ? null : (
        <InlineAlert tone="danger">{auth(`oauthErrors.${oauthError}`)}</InlineAlert>
      )}
      <Button asChild variant="primary" size="lg" className="w-full">
        <Link href="/sign-in">{t("signedOutSignIn")}</Link>
      </Button>
      {registration ? (
        <Button asChild variant="secondary" size="lg" className="w-full">
          <Link href="/register">{t("signedOutRegister")}</Link>
        </Button>
      ) : null}
      <OAuthButtons providers={providers} returnTo="/welcome" />
    </div>
  );
}
