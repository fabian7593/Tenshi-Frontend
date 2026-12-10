import type { Call, Reply } from "./platform";
import { editNotice, isNotice, noticeRows, restoreNotice } from "./system-notices";

/**
 * The templates of the notifications (`/Notification/*`), as backend 2.1s answers them: one code has one version per
 * language. The type, the email template and "send by email" are the same in every version; the texts are of each one.
 * Deleting a version deletes only it (the last one takes the template with it, and a system one keeps at least one). The
 * notices the platform sends by itself have their own rules (`system-notices.ts`). Test-only.
 */

type Template = Record<string, unknown> & { id: number; code: string; language: string };

/** Types a notification accepts (`NOTIFICATIONS.TYPES`), its email designs and how many tests a minute are allowed. */
export const TEMPLATE_OPTIONS = {
  types: ["GENERAL", "SYSTEM", "SECURITY", "BILLING"],
  email_templates: ["activeAccountPage", "confirmAccount"],
};
const SEND_TEST_LIMIT = 5;
/** What is the same in every version of a notification. */
const SHARED = ["type", "required_send_email", "email_template"] as const;

const answer = (status: number, message: string, data: unknown, info: string, extra = {}) => ({
  status,
  body: {
    status: { id: status === 200 ? 1 : status, message, http_code: status },
    data,
    info,
    ...extra,
  },
});
const ok = (data: unknown): Reply => answer(200, "Success", data, "Success");
const refuse = (status: number, info: string): Reply => answer(status, "Refused", null, info);
const reasonOf = (status: number, reason: string, field: string, info: string): Reply =>
  answer(status, status === 409 ? "Conflict" : "Bad Request", { reason, field }, info);

/** What the real backend reads back from MariaDB: the TINYINT flags as 0 / 1. */
function tinyints<T extends Record<string, unknown>>(row: T): T {
  for (const flag of ["required_send_email", "text_from_email_message_json"])
    (row as Record<string, unknown>)[flag] =
      row[flag] === true || row[flag] === 1 || row[flag] === "1" ? 1 : 0;
  return row;
}

const seeds = (): Template[] =>
  Array.from({ length: 12 }, (_, index) => ({
    id: index + 1,
    code: `notice_${String(index + 1).padStart(2, "0")}`,
    type: index % 2 === 0 ? "GENERAL" : "SYSTEM",
    is_system: index === 0,
    subject: `Subject ${String(index + 1)}`,
    email_message: `Message ${String(index + 1)}`,
    language: "en",
    // Like the real backend: TINYINT columns answer 0 / 1, not true / false (is_system is a real boolean).
    required_send_email: index % 2 === 0 ? 1 : 0,
    text_from_email_message_json: 0,
    created_date: "2026-01-15T10:00:00Z",
    // Backend 2.1r.2: a template is no notice of the platform, so nobody asks whether its text was changed
    customized: null,
    editable: true,
    variables: [],
  }));

export function createTemplatesMock(languages: () => string[]) {
  let rows: Template[] = seeds();
  let sendTests = 0;

  const versionsOf = (code: unknown) => rows.filter((row) => row.code === code);
  /** The version a person with this language gets: theirs, else the one of the default language, else the oldest. */
  const pick = (code: unknown, language?: string): Template | undefined => {
    const versions = versionsOf(code);
    return (
      versions.find((row) => row.language === language) ??
      versions.find((row) => row.language === languages()[0]) ??
      versions[0]
    );
  };
  const badType = (type: unknown) =>
    type !== undefined && type !== null && !TEMPLATE_OPTIONS.types.includes(String(type));

  function add(body: Record<string, unknown>): Reply {
    if (badType(body.type))
      return reasonOf(400, "invalid_type", "type", "Invalid notification type");
    const language = typeof body.language === "string" ? body.language : (languages()[0] ?? "en");
    if (!languages().includes(language))
      return reasonOf(400, "invalid_language", "language", "That language is not active");
    const versions = versionsOf(body.code);
    const first = versions[0];
    if (first !== undefined && isNotice(first))
      return reasonOf(400, "system_notification", "code", "A notice has all its versions");
    if (versions.some((row) => row.language === language))
      return reasonOf(409, "version_exists", "language", "That version already exists");
    const shared =
      first === undefined ? {} : Object.fromEntries(SHARED.map((key) => [key, first[key]]));
    const created = tinyints({
      type: "GENERAL",
      created_date: "2026-02-01T10:00:00Z",
      ...(first === undefined ? {} : { action_url: first.action_url }),
      ...body,
      ...shared,
      code: String(body.code),
      language,
      id: Math.max(0, ...rows.map((row) => row.id)) + 1,
      is_system: first?.is_system === true,
      customized: null,
      editable: true,
      variables: [],
    }) as Template;
    rows.push(created);
    return ok(created);
  }

  function edit(found: Template | undefined, body: Record<string, unknown>): Reply {
    if (found === undefined) return refuse(400, "Notification not found");
    if (badType(body.type))
      return reasonOf(400, "invalid_type", "type", "Invalid notification type");
    if (body.code !== undefined && body.code !== found.code)
      return reasonOf(400, "code_immutable", "code", "The code cannot be changed");
    if (isNotice(found)) {
      const refused = editNotice(found, body);
      return refused === null ? ok(found) : answer(400, "Bad Request", refused, "Notice rule");
    }
    tinyints(Object.assign(found, body));
    for (const row of versionsOf(found.code))
      for (const key of SHARED) if (body[key] !== undefined) row[key] = found[key];
    return ok(found);
  }

  function remove(found: Template | undefined): Reply {
    if (found === undefined) return refuse(400, "Notification not found");
    if (isNotice(found))
      return reasonOf(400, "system_notification", "code", "A notice is restored, not deleted");
    if (found.is_system === true && versionsOf(found.code).length === 1)
      return reasonOf(
        400,
        "system_notification",
        "code",
        "A system notification keeps at least one version",
      );
    rows = rows.filter((row) => row !== found);
    return ok(found);
  }

  function restore(found: Template | undefined): Reply {
    if (found === undefined) return refuse(404, "Notification not found");
    if (!isNotice(found))
      return reasonOf(400, "no_original_text", "id", "A template has no original text");
    if (found.editable !== true)
      return reasonOf(400, "not_editable", "id", "The code of the project writes it");
    restoreNotice(found);
    return ok(found);
  }

  function sendTest(body: Record<string, unknown>): Reply {
    const asked = typeof body.language === "string" ? body.language : undefined;
    const found =
      asked === undefined
        ? pick(body.code)
        : versionsOf(body.code).find((row) => row.language === asked);
    if (found === undefined) return refuse(asked === undefined ? 400 : 404, "Not found");
    sendTests += 1;
    if (sendTests > SEND_TEST_LIMIT) return refuse(429, "Too many tests, try again in a minute");
    return ok({
      code: found.code,
      language: found.language,
      channels: Number(found.required_send_email) === 1 ? ["email", "in_app"] : ["in_app"],
    });
  }

  function list(query: URLSearchParams): Reply {
    const q = (query.get("q") ?? "").toLowerCase();
    const sort = query.get("sort") ?? "id";
    const direction = query.get("order") === "desc" ? -1 : 1;
    const found = rows
      .filter((row) => q === "" || `${row.code} ${String(row.subject)}`.toLowerCase().includes(q))
      .sort((a, b) =>
        sort === "id"
          ? (a.id - b.id) * direction
          : String(a[sort]).localeCompare(String(b[sort])) * direction || a.id - b.id,
      );
    const size = Number(query.get("size") ?? 50);
    const page = Number(query.get("page") ?? 1);
    return answer(200, "Success", found.slice((page - 1) * size, page * size), "Success", {
      pagination: {
        total: found.length,
        page,
        size,
        total_pages: Math.max(1, Math.ceil(found.length / size)),
      },
    });
  }

  return {
    reset: () => {
      rows = seeds();
      sendTests = 0;
    },
    /** Puts the notices of the platform first in the list, as the backend writes them when it starts. */
    addSystemNotices: () => {
      rows = [...noticeRows(languages()), ...rows.filter((row) => !isNotice(row))];
    },
    /** `null`: not a route of this file. */
    route: ({ method, path, query, body }: Call): Reply | null => {
      if (!path.startsWith("/Notification/")) return null;
      const found = rows.find((row) => row.id === Number(query.get("id")));
      switch (`${method} ${path}`) {
        case "GET /Notification/get_all":
          return list(query);
        case "GET /Notification/get":
          return found === undefined ? refuse(400, "Notification not found") : ok(found);
        case "GET /Notification/versions": {
          const versions = versionsOf(query.get("code"));
          return versions.length === 0 ? refuse(404, "Notification not found") : ok(versions);
        }
        case "POST /Notification/add":
          return add(body);
        case "PUT /Notification/edit":
          return edit(found, body);
        case "DELETE /Notification/delete":
          return remove(found);
        case "POST /Notification/restore":
          return restore(found);
        case "POST /Notification/send_test":
          return sendTest(body);
        default:
          return null;
      }
    },
  };
}
