import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui";
import { signOutAction } from "@/features/auth";
import { loadFeatures, requireGuestContext } from "@/features/auth/server";
import { readSession } from "@/lib/session/server";
import { readInvitationToken } from "@/lib/session/write";
import type { CompanySite } from "@/lib/site";
import {
  dismissInvitationAction,
  joinInvitationAction,
  joinMyInvitationAction,
} from "./actions/company";
import { InvitationCard, InvitationList } from "./components/invitation-card";
import { SignedOutInvitation } from "./components/signed-out-invitation";
import { listMyInvitations } from "./dal/company";
import { readLinkInvitation } from "./dal/link-invitation";
import { showsLinkCard } from "./link-invitation-rules";

/**
 * `/welcome` at the own domain of a company: only the invitation that brought the person, the one of the link they opened
 * or the ones of this company that wait for the account. Nobody creates a company here nor hears about invitations of
 * other ones. With no invitation there is nothing to do: `/app` lets them in, or says that they have no access.
 */
export async function WelcomeAtCompany({ site }: { site: CompanySite }) {
  const [token, signedIn] = [await readInvitationToken(), await readSession()];
  if (signedIn === null) {
    if (token === null) return redirect("/sign-in");
    return (
      <SignedOutInvitation
        invitation={await readLinkInvitation(token)}
        providers={[]}
        registration={(await loadFeatures()).REGISTRATION}
      />
    );
  }
  const { session, context } = await requireGuestContext();
  const [t, listed, invitation] = await Promise.all([
    getTranslations("organizations.welcome"),
    listMyInvitations(session, site.organizationId),
    token === null ? null : readLinkInvitation(token),
  ]);
  if (token === null && listed.length === 0) return redirect("/app");
  return (
    <div className="mx-auto flex w-full max-w-[460px] flex-col gap-6">
      <section aria-labelledby="waiting-title" className="flex flex-col gap-3">
        <h1 id="waiting-title" className="font-display text-[26px] font-semibold">
          {t("waitingForYou")}
        </h1>
        {/* The list already has the invitation of the link when it is of this company: one card, not two */}
        {invitation !== null && showsLinkCard(invitation, listed) ? (
          <InvitationCard
            invitation={invitation}
            email={context.user.email}
            join={joinInvitationAction}
            dismiss={dismissInvitationAction}
            signOut={signOutAction}
          />
        ) : null}
        <InvitationList items={listed} join={joinMyInvitationAction} />
      </section>
      <form action={signOutAction} className="flex justify-center">
        <Button type="submit" variant="ghost">
          {t("signOut")}
        </Button>
      </form>
    </div>
  );
}
