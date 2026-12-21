import "server-only";
import { z } from "zod";
import { envelope, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import type { EmailChangeInput, PasswordChangeInput, ProfileInput } from "../schemas";
import { anyEnvelope, authed } from "./api";

const text = z.string().nullish();
/** `GET /me/profile` and `PUT /me/profile` (backend 2.1d/2.1e): any signed-in user, always about themselves. */
const profileWire = z.object({
  first_name: text,
  last_name: text,
  email: text,
  user_name: text,
  phone_number: text,
  language: text,
  profile_picture_url: text,
  /** The address a change of email waits for (backend 2.1e). */
  pending_email: text,
  /** Delivery state of the email: ok, unsubscribed, bounced or complained (backend 2.1e). */
  email_status: text,
  news_emails: z.boolean().nullish(),
});

export interface Profile {
  firstName: string;
  lastName: string;
  email: string;
  userName: string;
  phone: string;
  language: string;
  avatarUrl: string;
  pendingEmail: string;
  /** `ok | unsubscribed | bounced | complained` (empty when the backend does not say). */
  emailStatus: string;
  /** The "Receive news" switch (`news_emails`); true when the backend does not say. */
  newsEmails: boolean;
}

const toProfile = (wire: z.infer<typeof profileWire>): Profile => ({
  firstName: wire.first_name ?? "",
  lastName: wire.last_name ?? "",
  email: wire.email ?? "",
  userName: wire.user_name ?? "",
  phone: wire.phone_number ?? "",
  language: wire.language ?? "",
  avatarUrl: wire.profile_picture_url ?? "",
  pendingEmail: wire.pending_email ?? "",
  emailStatus: wire.email_status ?? "",
  newsEmails: wire.news_emails ?? (wire.email_status ?? "ok") === "ok",
});

/** The profile of the signed-in user, for every role. */
export async function loadProfile(session: SessionData): Promise<Result<Profile, ApiError>> {
  const result = await authed(session, "GET", "/me/profile", envelope(profileWire));
  return result.ok ? { ok: true, value: toProfile(result.value.data) } : result;
}

/** `PUT /me/profile`: only the five editable fields; an empty phone or picture clears it. */
export async function saveProfile(
  session: SessionData,
  input: ProfileInput,
): Promise<Result<Profile, ApiError>> {
  const result = await authed(session, "PUT", "/me/profile", envelope(profileWire), {
    body: {
      first_name: input.firstName,
      last_name: input.lastName,
      phone_number: input.phone,
      language: input.language,
      profile_picture_url: input.avatarUrl,
    },
  });
  return result.ok ? { ok: true, value: toProfile(result.value.data) } : result;
}

/**
 * `POST /me/password`: needs the current password; the backend closes the other sessions and keeps this one.
 * A wrong current password is a 400 (never a 401, so the session is not ended).
 */
export async function changePassword(
  session: SessionData,
  input: PasswordChangeInput,
): Promise<Result<unknown, ApiError>> {
  return authed(session, "POST", "/me/password", anyEnvelope, {
    body: { current_password: input.currentPassword, new_password: input.password },
  });
}

/** `POST /me/email` (backend 2.1e): a link goes to the new address; the change happens when it is opened. */
export async function requestEmailChange(
  session: SessionData,
  input: EmailChangeInput,
): Promise<Result<unknown, ApiError>> {
  return authed(session, "POST", "/me/email", anyEnvelope, {
    body: { new_email: input.newEmail, current_password: input.currentPassword },
  });
}

/** `DELETE /me/email`: takes back a change that waits for its link (the link stops working). */
export async function cancelEmailChange(session: SessionData): Promise<Result<unknown, ApiError>> {
  return authed(session, "DELETE", "/me/email", anyEnvelope);
}

/** The "Receive news" switch: `PUT /me/profile` with `news_emails` (409 `email_undeliverable` when the address bounced). */
export async function setNewsEmails(
  session: SessionData,
  on: boolean,
): Promise<Result<unknown, ApiError>> {
  return authed(session, "PUT", "/me/profile", anyEnvelope, { body: { news_emails: on } });
}
