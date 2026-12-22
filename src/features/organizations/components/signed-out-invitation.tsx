import { MailOpen } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { Button, InlineAlert } from "@/components/ui";
import type { OAuthErrorCode } from "@/lib/config/oauth";
import { OAuthButtons } from "@/features/auth";
import { linkCase, type LinkInvitation } from "../link-invitation-rules";

/**
 * The invitation of a person who is not signed in yet: the link of the email kept its token, and now they sign in (or
 * create the account) with the same email to join. The buttons of the providers bring them back to this page.
 */
export function SignedOutInvitation({
  invitation,
  providers,
  registration,
  oauthError,
}: {
  invitation: LinkInvitation;
  providers: readonly string[];
  registration: boolean;
  oauthError?: OAuthErrorCode | "generic";
}) {
  const t = useTranslations("organizations.invitation");
  const link = useTranslations("organizations.linkInvitation");
  const auth = useTranslations("auth");
  const now = linkCase(invitation, null);
  const company = invitation.kind === "found" ? invitation.company : "";
  const hint = invitation.kind === "found" ? invitation.emailHint : "";
  const agency = invitation.kind === "found" ? invitation.agency : null;
  // A link that no longer works does not ask for an account: only who has one may still sign in
  const works = now === "open" || now === "unknown";
  const title =
    now === "unknown" || now === "other"
      ? t("title")
      : now === "open"
        ? link("title", { company })
        : link(`${now}.title`, { company });
  const body =
    now === "unknown" || now === "other"
      ? t("signedOutBody")
      : now === "open"
        ? link("signedOut", { company, hint })
        : link(`${now}.body`, { company, hint, email: "" });
  return (
    <div className="mx-auto flex w-full max-w-[400px] flex-col gap-5">
      <div className="flex items-start gap-3">
        <MailOpen className="mt-1 size-6 shrink-0 text-accent" aria-hidden="true" />
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-[26px] font-semibold break-words">{title}</h1>
          <p className="text-[15px] break-words text-muted">{body}</p>
          {now === "open" && agency !== null ? (
            <p className="text-sm break-words text-muted">{link("agency", { agency, company })}</p>
          ) : null}
        </div>
      </div>
      {oauthError === undefined ? null : (
        <InlineAlert tone="danger">{auth(`oauthErrors.${oauthError}`)}</InlineAlert>
      )}
      <Button asChild variant="primary" size="lg" className="w-full">
        <Link href="/sign-in">{t("signedOutSignIn")}</Link>
      </Button>
      {registration && works ? (
        <Button asChild variant="secondary" size="lg" className="w-full">
          <Link href="/register">{t("signedOutRegister")}</Link>
        </Button>
      ) : null}
      {works ? <OAuthButtons providers={providers} returnTo="/welcome" /> : null}
    </div>
  );
}
