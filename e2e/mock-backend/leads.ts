import type { FeatureMock } from "./feature-mocks";
import type { Reply } from "./platform";

/**
 * The contacts of the landing (module `leads`, backend 2.2) in the mock backend. `POST /__leads` turns the module on for
 * a test (`{ on, answer }`) and answers what was received; `answer` makes the public form fail as the backend would
 * (`429`, `503`, or `email` for a refused email), and `silent` makes `GET /app/capabilities` fail. Off by default. Only the super admin holds its permissions. Test-only.
 */

interface Lead {
  id: number;
  kind: "demo" | "waitlist";
  email: string;
  name: string | null;
  company: string | null;
  message: string | null;
  language: string | null;
  status: "new" | "contacted" | "won" | "lost";
  notes: string | null;
  created_date: string;
  updated_date: string;
}

const envelope = (status: number, data: unknown, extra = {}): Reply => ({
  status,
  body: {
    status: {
      id: status === 200 ? 1 : status,
      message: status === 200 ? "Success" : "Error",
      http_code: status,
    },
    data,
    info: null,
    ...extra,
  },
});

const seed = (): Lead[] => [
  {
    id: 1,
    kind: "demo",
    email: "maria@bakery.example",
    name: "Maria Rojas",
    company: "Corner Bakery",
    message: "We are six people and we plan the week on a whiteboard. Can we see the calendar?",
    language: "es",
    status: "new",
    notes: null,
    created_date: "2026-12-20T15:20:00Z",
    updated_date: "2026-12-20T15:20:00Z",
  },
  {
    id: 2,
    kind: "demo",
    email: "leo@studio.example",
    name: "Leo Martins",
    company: "Blue Studio",
    message: null,
    language: "pt-BR",
    status: "contacted",
    notes: "Demo on Thursday at 10.",
    created_date: "2026-12-18T09:05:00Z",
    updated_date: "2026-12-19T12:00:00Z",
  },
  {
    id: 3,
    kind: "waitlist",
    email: "hana@mail.example",
    name: null,
    company: null,
    message: null,
    language: "ja",
    status: "new",
    notes: null,
    created_date: "2026-12-17T03:40:00Z",
    updated_date: "2026-12-17T03:40:00Z",
  },
];

const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() !== "" ? value.trim() : null;

export function createLeadsMock(): FeatureMock {
  let on = false;
  let silent = false;
  let answer: 429 | 503 | "email" | null = null;
  let leads = seed();
  let received: Record<string, unknown>[] = [];
  const isStaff = (role: { system_key: string | null }) => role.system_key === "super_admin";

  return {
    control: "leads",
    setup: (body) => {
      if (typeof body.on === "boolean") on = body.on;
      if (typeof body.silent === "boolean") silent = body.silent;
      if ("answer" in body) answer = (body.answer as typeof answer | undefined) ?? null;
      return { on, received, leads };
    },
    reset: () => {
      on = false;
      silent = false;
      answer = null;
      leads = seed();
      received = [];
    },
    modules: () => (on ? ["leads"] : []),
    silent: () => silent,
    permissions: (user) =>
      on && isStaff(user.role)
        ? ["lead.get_all", "lead.update", "lead.delete"].map((key) => ({ key, scope: "all" }))
        : [],
    publicRoute: ({ method, path, body }) => {
      if (!on || method !== "POST" || path !== "/leads") return null;
      if (answer === 429 || answer === 503) return envelope(answer, null);
      if (answer === "email")
        return envelope(400, { errors: [{ field: "email", code: "format", params: {} }] });
      received.push(body);
      // A robot gets the same answer, and nothing is kept
      const email = text(body.email);
      if (text(body.website) === null && email !== null) {
        const now = new Date().toISOString();
        leads.unshift({
          id: Math.max(0, ...leads.map((lead) => lead.id)) + 1,
          kind: body.kind === "waitlist" ? "waitlist" : "demo",
          email,
          name: text(body.name),
          company: text(body.company),
          message: text(body.message),
          language: text(body.language),
          status: "new",
          notes: null,
          created_date: now,
          updated_date: now,
        });
      }
      return envelope(200, { received: true });
    },
    route: ({ method, path, query, body }, context) => {
      if (!on || !path.startsWith("/leads/")) return null;
      if (!isStaff(context.user.role)) return envelope(403, null);
      if (method === "GET" && path === "/leads/get_all") {
        const q = (query.get("q") ?? "").toLowerCase();
        const found = leads.filter(
          (lead) =>
            (query.get("kind") ?? lead.kind) === lead.kind &&
            (query.get("status") ?? lead.status) === lead.status &&
            `${lead.email} ${lead.name ?? ""} ${lead.company ?? ""}`.toLowerCase().includes(q),
        );
        return envelope(200, found, {
          pagination: { page: 1, size: 25, total: found.length, total_pages: 1 },
        });
      }
      const lead = leads.find((one) => String(one.id) === query.get("id"));
      if (lead === undefined) return envelope(404, null);
      if (method === "PUT" && path === "/leads/edit") {
        if (typeof body.status === "string") lead.status = body.status as Lead["status"];
        if ("notes" in body) lead.notes = text(body.notes);
        return envelope(200, lead);
      }
      if (method === "DELETE" && path === "/leads/delete") {
        leads = leads.filter((one) => one !== lead);
        return envelope(200, { id: lead.id });
      }
      return null;
    },
  };
}
