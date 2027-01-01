import "server-only";
import { z } from "zod";
import { envelope, listEnvelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import { languageHeader } from "@/lib/i18n/backend-language";
import type { SessionData } from "@/lib/session/payload";
import { AUDIENCE_KINDS, type AnnouncementText, type AudienceKind } from "../schemas";

const STATES = ["connected", "not_configured", "log", "outbox"] as const;
export type EmailState = (typeof STATES)[number];

const settingsWire = z.object({
  provider: z.string(),
  state: z.enum(STATES),
  from: z.string().nullish(),
  queue: z.boolean().nullish(),
  tracks_bounces: z.boolean().nullish(),
  announcement_consent: z.string().nullish(),
  newsletter: z.boolean().nullish(),
  since_start: z
    .object({ sent: z.number(), failed: z.number(), not_sent: z.number() })
    .partial()
    .nullish(),
  people: z
    .object({
      subscribed: z.number(),
      unsubscribed: z.number(),
      bounced: z.number(),
      complained: z.number(),
    })
    .partial()
    .nullish(),
});

/** Whether email works, as the Email screen shows it (`GET /email/settings`). Never a secret. */
export interface EmailSettings {
  provider: string;
  state: EmailState;
  from: string;
  queue: boolean;
  tracksBounces: boolean;
  /** The consent people must have given to get announcements; null: everybody who did not unsubscribe. */
  consent: string | null;
  sinceStart: { sent: number; failed: number; notSent: number };
  /** The application asks people whether they want its news, and only who said yes gets them. */
  newsletter: boolean;
  /** `subscribed`: who gets the news today; the others, the addresses that do not. */
  people: { subscribed: number; unsubscribed: number; bounced: number; complained: number };
}

/** `GET /email/settings`. */
export async function loadEmailSettings(
  session: SessionData,
): Promise<Result<EmailSettings, ApiError>> {
  const result = await tenshi().request({
    path: "/email/settings",
    accessToken: session.at,
    schema: envelope(settingsWire),
  });
  if (!result.ok) return result;
  const data = result.value.data;
  return {
    ok: true,
    value: {
      provider: data.provider,
      state: data.state,
      from: data.from ?? "",
      queue: data.queue === true,
      tracksBounces: data.tracks_bounces === true,
      consent:
        data.announcement_consent === undefined || data.announcement_consent === ""
          ? null
          : (data.announcement_consent ?? null),
      sinceStart: {
        sent: data.since_start?.sent ?? 0,
        failed: data.since_start?.failed ?? 0,
        notSent: data.since_start?.not_sent ?? 0,
      },
      newsletter: data.newsletter === true,
      people: {
        subscribed: data.people?.subscribed ?? 0,
        unsubscribed: data.people?.unsubscribed ?? 0,
        bounced: data.people?.bounced ?? 0,
        complained: data.people?.complained ?? 0,
      },
    },
  };
}

const testWire = z.object({ sent: z.boolean(), to: z.string(), state: z.enum(STATES) });

/** `POST /email/test`: a test email, now, to the address of who asks. */
export async function sendTestEmail(
  session: SessionData,
): Promise<Result<z.infer<typeof testWire>, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/email/test",
    accessToken: session.at,
    headers: await languageHeader(),
    schema: envelope(testWire),
  });
  return result.ok ? { ok: true, value: result.value.data } : result;
}

const STATUSES = ["queued", "sending", "sent", "failed"] as const;
export type AnnouncementStatus = (typeof STATUSES)[number];

const announcementWire = z.object({
  id: z.number(),
  subject: z.string(),
  languages: z.array(z.string()),
  audience: z.enum(AUDIENCE_KINDS),
  audience_ids: z.array(z.string()).nullish(),
  status: z.enum(STATUSES),
  recipients: z.number(),
  sent: z.number(),
  created_date: z.string(),
  finished_date: z.string().nullish(),
});

/** One announcement of the list. */
export interface Announcement {
  id: string;
  subject: string;
  languages: string[];
  audience: AudienceKind;
  /** How many plans or companies were chosen. */
  chosen: number;
  status: AnnouncementStatus;
  recipients: number;
  sent: number;
  createdAt: string;
}

const announcementOf = (row: z.infer<typeof announcementWire>): Announcement => ({
  id: String(row.id),
  subject: row.subject,
  languages: row.languages,
  audience: row.audience,
  chosen: row.audience_ids?.length ?? 0,
  status: row.status,
  recipients: row.recipients,
  sent: row.sent,
  createdAt: row.created_date,
});

/** `GET /email/announcements`: the newest first. */
export async function listAnnouncements(
  session: SessionData,
  page: number,
  size: number,
): Promise<Result<{ rows: Announcement[]; total: number }, ApiError>> {
  const result = await tenshi().request({
    path: "/email/announcements",
    accessToken: session.at,
    query: { page, size },
    schema: listEnvelope(announcementWire),
  });
  if (!result.ok) return result;
  const rows = result.value.data.map(announcementOf);
  return { ok: true, value: { rows, total: result.value.pagination?.total ?? rows.length } };
}

const audiencesWire = z.object({
  kinds: z.array(z.string()),
  plans: z.array(z.object({ code: z.string(), name: z.string() })),
  companies: z.array(z.object({ id: z.string(), name: z.string() })),
});

/** What an announcement can go to. */
export interface Audiences {
  kinds: AudienceKind[];
  plans: { code: string; name: string }[];
  companies: { id: string; name: string }[];
}

/** `GET /email/announcements/audiences?company=`: the plans, and up to 20 companies by name. */
export async function loadAudiences(
  session: SessionData,
  company: string,
): Promise<Result<Audiences, ApiError>> {
  const result = await tenshi().request({
    path: "/email/announcements/audiences",
    accessToken: session.at,
    headers: await languageHeader(),
    query: company === "" ? {} : { company },
    schema: envelope(audiencesWire),
  });
  if (!result.ok) return result;
  const data = result.value.data;
  return {
    ok: true,
    value: {
      kinds: AUDIENCE_KINDS.filter((kind) => data.kinds.includes(kind)),
      plans: data.plans,
      companies: data.companies,
    },
  };
}

const previewWire = z.object({
  matching: z.number(),
  recipients: z.number(),
  unsubscribed: z.number(),
  without_consent: z.number(),
  by_language: z.array(z.object({ language: z.string(), people: z.number() })),
  previews: z.array(
    z.object({ language: z.string(), subject: z.string(), html: z.string(), text: z.string() }),
  ),
});

/** How many people get an announcement, and the email of each language. */
export interface AnnouncementPreview {
  matching: number;
  recipients: number;
  unsubscribed: number;
  withoutConsent: number;
  byLanguage: { language: string; people: number }[];
  previews: { language: string; subject: string; html: string; text: string }[];
}

type AnnouncementBody = {
  audience: { kind: AudienceKind; ids: string[] };
  texts: Record<string, AnnouncementText>;
};

/** `POST /email/announcements/preview`: changes nothing. */
export async function previewAnnouncement(
  session: SessionData,
  body: AnnouncementBody,
): Promise<Result<AnnouncementPreview, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/email/announcements/preview",
    accessToken: session.at,
    headers: await languageHeader(),
    body,
    schema: envelope(previewWire),
  });
  if (!result.ok) return result;
  const { without_consent: withoutConsent, by_language: byLanguage, ...rest } = result.value.data;
  return { ok: true, value: { ...rest, withoutConsent, byLanguage } };
}

/** `POST /email/announcements/send`: saved and handed to the queue. */
export async function sendAnnouncement(
  session: SessionData,
  body: AnnouncementBody,
): Promise<Result<Announcement, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/email/announcements/send",
    accessToken: session.at,
    headers: await languageHeader(),
    body,
    schema: envelope(announcementWire),
  });
  return result.ok ? { ok: true, value: announcementOf(result.value.data) } : result;
}
