import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { LoadError } from "@/components/ui";
import { oauthErrorCode } from "@/lib/config/oauth";
import { hasModule, shownRole } from "@/lib/session";
import { THEME_COOKIE } from "@/lib/session/cookies";
import { shownTheme, type Theme } from "@/lib/session/theme";
import { setPreferenceAction } from "@/features/auth";
import {
  loadFeatures,
  loadLocales,
  loadOAuthProviders,
  loadPasswordPolicy,
  requireContext,
} from "@/features/auth/server";
import { legalLinksHere } from "@/features/legal/server";
import { listConsents, listIdentities } from "./dal/privacy";
import { loadNoticeTopics } from "./dal/notices";
import { loadProfile } from "./dal/profile";
import { listSessions, twoFactorStatus } from "./dal/security";
import { EmailChangeForm } from "./components/email-change-form";
import { NewsSwitch } from "./components/news-switch";
import { NoticeChoices } from "./components/notice-choices";
import { ConnectedList } from "./components/connected-list";
import { PasswordForm } from "./components/password-form";
import { PreferencesForm } from "./components/preferences-form";
import { PrivacyPanel } from "./components/privacy-panel";
import { ProfileForm } from "./components/profile-form";
import { RoleCard } from "./components/role-card";
import { SessionsList } from "./components/sessions-list";
import { TwoFactorPanel } from "./components/two-factor-panel";

/** `/account`: the profile. */
export async function ProfilePage() {
  const { session, context } = await requireContext();
  const profile = await loadProfile(session);
  if (!profile.ok) return <LoadError />;
  const role = shownRole(context);
  return (
    <>
      <ProfileForm profile={profile.value} />
      <EmailChangeForm profile={profile.value} />
      {role === null ? null : (
        <RoleCard role={role} everything={context.role.systemKey === "super_admin"} />
      )}
    </>
  );
}

/** `/account/security`: password and two-factor authentication. */
export async function SecurityPage() {
  const { session } = await requireContext();
  const features = await loadFeatures();
  const status = features.TWO_FACTOR ? await twoFactorStatus(session) : null;
  return (
    <>
      <PasswordForm policy={await loadPasswordPolicy()} />
      {status === null ? null : status.ok ? (
        <TwoFactorPanel status={status.value} />
      ) : (
        <LoadError />
      )}
    </>
  );
}

/** `/account/sessions`: where the account is signed in. */
export async function SessionsPage() {
  if (!(await loadFeatures()).SESSIONS_PAGE) notFound();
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
export async function ConnectedPage({
  oauth,
  connected,
}: {
  /** `?oauth=`: the code of a refused link (closed list). */
  oauth?: string;
  /** `?connected=`: the provider the link just made; only believed when the account really has it. */
  connected?: string;
} = {}) {
  const { session, context } = await requireContext();
  if (!hasModule(context, "oauth")) notFound();
  const [identities, offered] = await Promise.all([listIdentities(session), loadOAuthProviders()]);
  if (!identities.ok) return <LoadError />;
  const linked = new Set(identities.value.map((item) => item.provider));
  const available = offered.filter((provider) => !linked.has(provider));
  // Nothing linked and nothing to link: the tab is hidden, and an old link goes back to the profile instead of a dead end
  if (linked.size === 0 && offered.length === 0) redirect("/account");
  const notice =
    oauth !== undefined
      ? { error: oauthErrorCode(oauth) }
      : connected !== undefined && linked.has(connected)
        ? { linked: connected }
        : undefined;
  return <ConnectedList identities={identities.value} available={available} notice={notice} />;
}

/** The theme this browser shows: the only one there is when the backend has the module `preferences` off. */
async function themeHere(): Promise<Theme> {
  return shownTheme((await cookies()).get(THEME_COOKIE)?.value);
}

/** `/account/preferences`: language, theme and which notices to receive. */
export async function PreferencesPage() {
  const { session, context } = await requireContext();
  const [profile, features, locale, locales, topics] = await Promise.all([
    loadProfile(session),
    loadFeatures(),
    getLocale(),
    loadLocales(),
    hasModule(context, "notification") ? loadNoticeTopics(session) : null,
  ]);
  const everywhere = hasModule(context, "preferences");
  return (
    <>
      <PreferencesForm
        locale={locale}
        locales={locales}
        // "system" is also what the backend says of who never chose
        theme={everywhere && context.theme !== "system" ? context.theme : await themeHere()}
        everywhere={everywhere}
        setPreference={setPreferenceAction}
      />
      {/* Its names come from the backend in the language of the page: with another language it starts again */}
      {topics === null ? null : topics.ok ? (
        <NoticeChoices key={locale} topics={topics.value} />
      ) : (
        <LoadError />
      )}
      {profile.ok && features.NEWS_PREFERENCES ? (
        <NewsSwitch status={profile.value.emailStatus} enabled={profile.value.newsEmails} />
      ) : null}
    </>
  );
}

/** `/account/privacy`: export, consents and deleting the account. */
export async function PrivacyPage() {
  const features = await loadFeatures();
  if (!features.PRIVACY_PAGE) notFound();
  const { session, context } = await requireContext();
  const [consents, status] = await Promise.all([listConsents(session), twoFactorStatus(session)]);
  if (!consents.ok) return <LoadError />;
  return (
    <PrivacyPanel
      news={features.NEWS_PREFERENCES}
      links={await legalLinksHere()}
      consents={consents.value}
      email={context.user.email}
      twoFactor={status.ok && status.value.enabled}
    />
  );
}
