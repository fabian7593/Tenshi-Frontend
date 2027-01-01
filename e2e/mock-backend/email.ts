import type { FeatureMock, FeatureMockCall } from "./feature-mocks";
import type { Reply } from "./platform";

/**
 * Phase 4 (spec 130): the Email screen and the announcements in the mock backend. `POST /__email` turns it on for a
 * test (`{ on, state }`) and answers what was sent. Off by default. Only the super admin holds `send_mail.create`;
 * anybody else gets 403, as the backend answers. Test-only.
 */

type State = "connected" | "not_configured" | "log" | "outbox";
interface Text {
  subject: string;
  body: string;
}
interface Announcement {
  id: number;
  subject: string;
  languages: string[];
  audience: "everyone" | "plans" | "companies";
  audience_ids: string[];
  status: "queued" | "sending" | "sent" | "failed";
  recipients: number;
  sent: number;
  created_date: string;
  finished_date: string | null;
}

const PLANS = [
  { code: "starter", name: "Starter" },
  { code: "pro", name: "Pro" },
];
const COMPANIES = [
  { id: "org-bakery", name: "Corner Bakery" },
  { id: "org-studio", name: "Blue Studio" },
  { id: "org-clinic", name: "North Clinic" },
];
/** Who gets an announcement in the mock: people by language, and how many are left out. */
const PEOPLE: Record<string, { en: number; es: number; unsubscribed: number }> = {
  everyone: { en: 9, es: 3, unsubscribed: 2 },
  starter: { en: 3, es: 1, unsubscribed: 1 },
  pro: { en: 2, es: 2, unsubscribed: 0 },
  "org-bakery": { en: 2, es: 1, unsubscribed: 0 },
  "org-studio": { en: 0, es: 0, unsubscribed: 1 },
  "org-clinic": { en: 1, es: 0, unsubscribed: 0 },
};

const envelope = (status: number, data: unknown, info: string, extra = {}): Reply => ({
  status,
  body: {
    status: {
      id: status === 200 ? 1 : status,
      message: status === 200 ? "Success" : "Error",
      http_code: status,
    },
    data,
    info,
    ...extra,
  },
});
const ok = (data: unknown, extra = {}) => envelope(200, data, "Success", extra);

const textsOf = (body: Record<string, unknown>): Record<string, Text> | null => {
  const texts = body.texts;
  if (typeof texts !== "object" || texts === null) return null;
  const read: Record<string, Text> = {};
  for (const [language, value] of Object.entries(texts as Record<string, unknown>)) {
    const text = value as Partial<Text>;
    if (typeof text.subject !== "string" || typeof text.body !== "string") return null;
    if (text.subject.trim() === "" || text.body.trim() === "") return null;
    read[language] = { subject: text.subject.trim(), body: text.body.trim() };
  }
  return Object.keys(read).length === 0 ? null : read;
};

const audienceOf = (
  body: Record<string, unknown>,
): { kind: Announcement["audience"]; ids: string[] } | null => {
  const audience = body.audience as { kind?: unknown; ids?: unknown } | undefined;
  const kind = audience?.kind;
  if (kind !== "everyone" && kind !== "plans" && kind !== "companies") return null;
  const ids = Array.isArray(audience?.ids) ? audience.ids.map(String) : [];
  if (kind !== "everyone" && ids.length === 0) return null;
  return { kind, ids: kind === "everyone" ? [] : ids };
};

/** The people of [audience], by language, as the backend counts them (each person once). */
function count(audience: { kind: string; ids: string[] }) {
  const groups = audience.kind === "everyone" ? ["everyone"] : audience.ids;
  return groups.reduce(
    (sum, id) => {
      const group = PEOPLE[id] ?? { en: 0, es: 0, unsubscribed: 0 };
      return {
        en: sum.en + group.en,
        es: sum.es + group.es,
        unsubscribed: sum.unsubscribed + group.unsubscribed,
      };
    },
    { en: 0, es: 0, unsubscribed: 0 },
  );
}

const html = (text: Text) =>
  `<div style="font-family:sans-serif;padding:24px"><h1 style="font-size:20px">${text.subject}</h1>` +
  text.body
    .split(/\n\s*\n/)
    .map((paragraph) => `<p>${paragraph}</p>`)
    .join("") +
  `<p style="color:#666;font-size:12px">Unsubscribe from news</p></div>`;

type Preview =
  | { error: Reply }
  | {
      audience: { kind: Announcement["audience"]; ids: string[] };
      texts: Record<string, Text>;
      data: {
        matching: number;
        recipients: number;
        unsubscribed: number;
        without_consent: number;
        by_language: { language: string; people: number }[];
        previews: { language: string; subject: string; html: string; text: string }[];
      };
    };

function preview(body: Record<string, unknown>): Preview {
  const texts = textsOf(body);
  if (texts === null) return { error: envelope(400, { reason: "invalid_texts" }, "Invalid Body") };
  const audience = audienceOf(body);
  if (audience === null)
    return { error: envelope(400, { reason: "invalid_audience" }, "Invalid Body") };
  const people = count(audience);
  return {
    audience,
    texts,
    data: {
      matching: people.en + people.es + people.unsubscribed,
      recipients: people.en + people.es,
      unsubscribed: people.unsubscribed,
      without_consent: 0,
      by_language: (["en", "es"] as const)
        .map((language) => ({ language, people: people[language] }))
        .filter((row) => row.people > 0),
      previews: Object.entries(texts).map(([language, text]) => ({
        language,
        subject: text.subject,
        html: html(text),
        text: text.body,
      })),
    },
  };
}

export function createEmailMock(): FeatureMock {
  let on = false;
  let state: State = "connected";
  /** EMAIL.NEWSLETTER (backend 2.5): with it on the announcements need the consent `marketing`. */
  let newsletter = false;
  let announcements: Announcement[] = [];
  let tests: string[] = [];

  const superAdmin = (systemKey: string | null) => systemKey === "super_admin";

  const route = (call: FeatureMockCall, allowed: boolean, email: string): Reply | null => {
    const { method, path } = call;
    if (!on || !path.startsWith("/email/")) return null;
    if (!allowed) return envelope(403, null, "Forbidden");
    if (method === "GET" && path === "/email/settings")
      return ok({
        provider: state === "connected" || state === "not_configured" ? "smtp" : state,
        state,
        from: state === "not_configured" ? "" : "hello@example.com",
        queue: true,
        tracks_bounces: true,
        announcement_consent: newsletter ? "marketing" : "",
        newsletter,
        since_start: { sent: 42, failed: 1, not_sent: 3 },
        people: { subscribed: 36, unsubscribed: 4, bounced: 1, complained: 0 },
      });
    if (method === "POST" && path === "/email/test") {
      tests.push(email);
      return ok({ sent: state === "connected", to: email, state });
    }
    if (method === "GET" && path === "/email/announcements") {
      const page = Math.max(1, Number(call.query.get("page") ?? 1));
      const size = Math.max(1, Number(call.query.get("size") ?? 10));
      const newest = [...announcements].reverse();
      return ok(newest.slice((page - 1) * size, page * size), {
        pagination: {
          total: newest.length,
          page,
          size,
          total_pages: Math.max(1, Math.ceil(newest.length / size)),
        },
      });
    }
    if (method === "GET" && path === "/email/announcements/audiences") {
      const name = (call.query.get("company") ?? "").toLowerCase();
      return ok({
        kinds: ["everyone", "plans", "companies"],
        plans: PLANS,
        companies: COMPANIES.filter((company) => company.name.toLowerCase().includes(name)),
      });
    }
    if (method === "POST" && path === "/email/announcements/preview") {
      const read = preview(call.body);
      return "error" in read ? read.error : ok(read.data);
    }
    if (method === "POST" && path === "/email/announcements/send") {
      const read = preview(call.body);
      if ("error" in read) return read.error;
      if (read.data.recipients === 0)
        return envelope(409, { reason: "no_recipients" }, "There Are Not Info");
      const now = new Date().toISOString();
      const saved: Announcement = {
        id: announcements.length + 1,
        subject: Object.values(read.texts)[0]?.subject ?? "",
        languages: Object.keys(read.texts),
        audience: read.audience.kind,
        audience_ids: read.audience.ids,
        // The queue of the mock delivers at once
        status: "sent",
        recipients: read.data.recipients,
        sent: read.data.recipients,
        created_date: now,
        finished_date: now,
      };
      announcements.push(saved);
      return ok(saved);
    }
    return null;
  };

  return {
    control: "email",
    setup: (body) => {
      if (typeof body.on === "boolean") on = body.on;
      if (typeof body.newsletter === "boolean") newsletter = body.newsletter;
      if (
        body.state === "connected" ||
        body.state === "not_configured" ||
        body.state === "log" ||
        body.state === "outbox"
      )
        state = body.state;
      return { on, state, announcements, tests };
    },
    reset: () => {
      on = false;
      state = "connected";
      newsletter = false;
      announcements = [];
      tests = [];
    },
    modules: () => (on ? ["email"] : []),
    permissions: (user) =>
      on && superAdmin(user.role.system_key) ? [{ key: "send_mail.create", scope: "all" }] : [],
    // The permission comes from this mock (`permissions` above), so the role decides, as it does there
    route: (call, context) =>
      route(call, superAdmin(context.user.role.system_key), context.user.email),
  };
}
