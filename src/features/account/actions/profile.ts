"use server";

import { revalidatePath } from "next/cache";
import { resolveLocale } from "@/lib/i18n/locale";
import { writeLocaleCookie, writeSessionCookie } from "@/lib/session/write";
import { failedRulesOf, fieldErrorsOf, reasonOf } from "@/lib/validation";
import {
  cancelEmailChange,
  changePassword,
  requestEmailChange,
  saveProfile,
  setNewsEmails,
} from "../dal/profile";
import { setConsent } from "../dal/privacy";
import {
  CONSENT_VERSION,
  emailChangeSchema,
  passwordChangeSchema,
  profileSchema,
  type AccountState,
} from "../schemas";
import { actionContext, stateOf, text } from "./state";

/**
 * Saves the profile with `PUT /me/profile`: every signed-in user may edit themselves, so there is no permission to
 * check (the backend ignores any other field and answers a bad one with a 400 that says what to fix).
 */
export async function saveProfileAction(
  _previous: AccountState,
  formData: FormData,
): Promise<AccountState> {
  const access = await actionContext();
  if (access === null) return { error: "notAllowed" };
  const parsed = profileSchema.safeParse({
    firstName: text(formData.get("firstName")),
    lastName: text(formData.get("lastName")),
    phone: text(formData.get("phone")),
    language: text(formData.get("language")),
    avatarUrl: text(formData.get("avatarUrl")),
  });
  if (!parsed.success) return { fields: fieldErrorsOf(parsed.error) };
  const result = await saveProfile(access.session, parsed.data);
  if (!result.ok) return stateOf(result.error);
  // The backend keeps one language per account (the profile and the preferences are the same one): the page follows it
  const locale = resolveLocale(parsed.data.language);
  if (locale !== null && locale !== access.session.locale) {
    await writeLocaleCookie(locale);
    await writeSessionCookie({ ...access.session, locale });
    revalidatePath("/", "layout");
  }
  revalidatePath("/account");
  return { ok: true };
}

/**
 * A wrong current password and "same as the current one" are a 400 (never a 401, so the session stays) with
 * `data.reason` (`current_password_wrong`, `same_as_current`): the code decides, never the text of `info`.
 */

/** Changes the password with `POST /me/password` (current + new); the backend closes the other sessions. */
export async function changePasswordAction(
  _previous: AccountState,
  formData: FormData,
): Promise<AccountState> {
  const access = await actionContext();
  if (access === null) return { error: "notAllowed" };
  const parsed = passwordChangeSchema.safeParse({
    currentPassword: text(formData.get("currentPassword")),
    password: text(formData.get("password")),
  });
  if (!parsed.success) return { fields: fieldErrorsOf(parsed.error) };
  const result = await changePassword(access.session, parsed.data);
  if (result.ok) return { ok: true };
  const rules = result.error.kind === "http" ? failedRulesOf(result.error.body) : null;
  if (rules !== null) return { fields: { password: "weakPassword" }, passwordRules: rules };
  const reason = result.error.kind === "http" ? reasonOf(result.error.body) : null;
  if (reason === "current_password_wrong") return { fields: { currentPassword: "wrongPassword" } };
  if (reason === "same_as_current") return { fields: { password: "samePassword" } };
  return stateOf(result.error);
}

/** Asks to change the email: needs the current password; a link goes to the new address (the change waits for it). */
export async function changeEmailAction(
  _previous: AccountState,
  formData: FormData,
): Promise<AccountState> {
  const access = await actionContext();
  if (access === null) return { error: "notAllowed" };
  const parsed = emailChangeSchema.safeParse({
    newEmail: text(formData.get("newEmail")),
    currentPassword: text(formData.get("currentPassword")),
  });
  if (!parsed.success) return { fields: fieldErrorsOf(parsed.error) };
  const result = await requestEmailChange(access.session, parsed.data);
  if (result.ok) {
    revalidatePath("/account");
    return { ok: true };
  }
  const error = result.error;
  if (error.kind === "http") {
    const reason = reasonOf(error.body);
    if (reason === "current_password_wrong")
      return { fields: { currentPassword: "wrongPassword" } };
    if (reason === "email_in_use") return { fields: { newEmail: "emailInUse" } };
    if (reason === "same_as_current_email") return { fields: { newEmail: "sameEmail" } };
    if (reason === "invalid_email") return { fields: { newEmail: "invalidEmail" } };
    if (reason === "account_locked" || error.status === 429) return { error: "tooManyRequests" };
  }
  return stateOf(error);
}

/** Takes back a change of email that still waits for its link. */
export async function cancelEmailChangeAction(): Promise<AccountState> {
  const access = await actionContext();
  if (access === null) return { error: "notAllowed" };
  const result = await cancelEmailChange(access.session);
  if (!result.ok) return stateOf(result.error);
  revalidatePath("/account");
  return { ok: true };
}

/** The "Receive news" switch: saves at once. */
export async function setNewsEmailsAction(on: boolean): Promise<AccountState> {
  const access = await actionContext();
  if (access === null) return { error: "notAllowed" };
  const result = await setNewsEmails(access.session, on);
  if (!result.ok) return stateOf(result.error);
  // The same choice as a consent, for a project that asks one for its announcements (EMAIL.ANNOUNCEMENT_CONSENT of the
  // backend). The switch is already saved: a backend without the privacy module only says there is no such address.
  await setConsent(access.session, { type: "marketing", version: CONSENT_VERSION, granted: on });
  revalidatePath("/account/preferences");
  return { ok: true };
}
