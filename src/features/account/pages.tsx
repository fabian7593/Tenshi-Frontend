import { notFound } from "next/navigation";
import { LoadError } from "@/components/ui";
import { getConfig } from "@/lib/config/server";
import { hasModule } from "@/lib/session";
import { setPreferenceAction } from "@/features/auth";
import { loadPasswordPolicy, requireContext } from "@/features/auth/server";
import { LOCALES } from "@/lib/i18n/locale";
import { listConsents, listIdentities } from "./dal/privacy";
import { loadProfile } from "./dal/profile";
import { listSessions, twoFactorStatus } from "./dal/security";
import { EmailChangeForm } from "./components/email-change-form";
import { NewsSwitch } from "./components/news-switch";
import { ConnectedList } from "./components/connected-list";
import { PasswordForm } from "./components/password-form";
import { PreferencesForm } from "./components/preferences-form";
import { PrivacyPanel } from "./components/privacy-panel";
import { ProfileForm } from "./components/profile-form";
import { SessionsList } from "./components/sessions-list";
import { TwoFactorPanel } from "./components/two-factor-panel";

/** `/account`: the profile. */
export async function ProfilePage() {
  const { session } = await requireContext();
  const profile = await loadProfile(session);
  if (!profile.ok) return <LoadError />;
  return (
    <>
      <ProfileForm profile={profile.value} locales={LOCALES} />
      <EmailChangeForm profile={profile.value} />
    </>
  );
}

/** `/account/security`: password and two-factor authentication. */
export async function SecurityPage() {
  const { session } = await requireContext();
  const status = await twoFactorStatus(session);
  return (
    <>
      <PasswordForm policy={await loadPasswordPolicy()} />
      {status.ok ? <TwoFactorPanel status={status.value} /> : <LoadError />}
    </>
  );
}

/** `/account/sessions`: where the account is signed in. */
export async function SessionsPage() {
  const { session } = await requireContext();
  const rows = await listSessions(session);
  const { context } = await requireContext();
  return rows.ok ? (
    <SessionsList rows={rows.value} maxPerUser={context.sessions.maxPerUser} />
  ) : (
    <LoadError />
  );
}

/** `/account/connected`: linked providers (only with the oauth module on). */
export async function ConnectedPage() {
  const { session, context } = await requireContext();
  if (!hasModule(context, "oauth")) notFound();
  const identities = await listIdentities(session);
  if (!identities.ok) return <LoadError />;
  const linked = new Set(identities.value.map((item) => item.provider));
  const available = getConfig().oauthProviders.filter((provider) => !linked.has(provider));
  return <ConnectedList identities={identities.value} available={available} />;
}

/** `/account/preferences`: language and theme. */
export async function PreferencesPage() {
  const { session, context } = await requireContext();
  const profile = await loadProfile(session);
  return (
    <>
      <PreferencesForm
        locale={context.locale}
        locales={LOCALES}
        theme={context.theme}
        setPreference={setPreferenceAction}
      />
      {profile.ok ? (
        <NewsSwitch status={profile.value.emailStatus} enabled={profile.value.newsEmails} />
      ) : null}
    </>
  );
}

/** `/account/privacy`: export, consents and deleting the account. */
export async function PrivacyPage() {
  const { session, context } = await requireContext();
  const [consents, status] = await Promise.all([listConsents(session), twoFactorStatus(session)]);
  if (!consents.ok) return <LoadError />;
  return (
    <PrivacyPanel
      consents={consents.value}
      email={context.user.email}
      twoFactor={status.ok && status.value.enabled}
    />
  );
}
