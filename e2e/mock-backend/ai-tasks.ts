import type { Reply } from "./platform";

/**
 * Step 5c, the tasks in cards in the mock backend (backend 3.1.24): `GET`/`POST /ai/tasks`, `PUT`/`DELETE
 * /ai/tasks/:id`, and the question of a task (`POST /ai/chat { task }`). Of the app: "My team at a glance" (no blanks) and
 * "Invite a person" (an email and a role) while the model may work in the app, and "Write an email". Of the company: who
 * holds `ai.tasks` writes them, for everybody or some roles. Mine: only its person. `tasks` of `/__ai` turns the piece
 * on (`off` by default, so the other suites see the chat without it). Test-only.
 */

const envelope = (status: number, message: string, data: unknown) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info: status === 200 ? "Success" : "INTERNAL-ONLY tasks",
});
const ok = (data: unknown): Reply => ({ status: 200, body: envelope(200, "Success", data) });
const refuse = (status: number, data: unknown = null): Reply => ({
  status,
  body: envelope(status, "Refused", data),
});

interface Field {
  name: string;
  label: string;
  placeholder: string | null;
  kind: "text" | "long_text" | "email" | "choice";
  max: number;
  choices: { value: string; label: string }[] | null;
}
interface Task {
  id: string;
  origin: "mine" | "company" | "app";
  /** Its company and, for one of a person, whose it is. */
  space: string | null;
  owner: string | null;
  title: string;
  description: string;
  text: string;
  fields: Field[];
  uses: Record<string, boolean> | null;
  roles: string[] | null;
}

/** Who asks, in the company entered. */
export interface TaskWho {
  email: string;
  organizationId: string | null;
  role: string | null;
  manages: boolean;
  /** The model may work in the app. */
  app: boolean;
}

const ROLES = [
  { code: "manager", name: "Manager" },
  { code: "support", name: "Support" },
  { code: "member", name: "Member" },
];
const LIMITS = { title: 80, description: 160, text: 4000, blanks: 6, mine: 50, company: 100 };

const OF_THE_APP: Task[] = [
  {
    id: "team-summary",
    origin: "app",
    space: null,
    owner: null,
    title: "My team at a glance",
    description: "Who is in the team, with their roles.",
    text: "Who is in the team? List each person with their name and their role.",
    fields: [],
    uses: { app: true },
    roles: null,
  },
  {
    id: "invite-person",
    origin: "app",
    space: null,
    owner: null,
    title: "Invite a person",
    description: "The invitation goes by email, after you approve it.",
    text: "Invite [email] to the team. The code of their role is: [role].",
    fields: [
      { name: "email", label: "Email", placeholder: null, kind: "email", max: 254, choices: null },
      {
        name: "role",
        label: "Role",
        placeholder: null,
        kind: "choice",
        max: 100,
        choices: ROLES.map((role) => ({ value: role.code, label: role.name })),
      },
    ],
    uses: { app: true },
    roles: null,
  },
  {
    id: "write-email",
    origin: "app",
    space: null,
    owner: null,
    title: "Write an email",
    description: "Ready to copy and send.",
    text: "Write an email to [recipient] about this: [topic].",
    fields: ["recipient", "topic"].map((name, index) => ({
      name,
      label: index === 0 ? "Who is it for?" : "What is it about?",
      placeholder: null,
      kind: index === 0 ? "text" : "long_text",
      max: 500,
      choices: null,
    })),
    uses: { general: true },
    roles: null,
  },
];

const blanksOf = (text: string) => [
  ...new Set([...text.matchAll(/\[([^[\]\n]{2,60})\]/g)].map((match) => match[1] ?? "")),
];

export function createAiTasksMock() {
  let piece: "on" | "off" | "not_in_plan" = "off";
  let next = 1;
  const written = new Map<string, Task>();

  const reset = () => {
    piece = "off";
    next = 1;
    written.clear();
  };

  const seen = (who: TaskWho): Task[] => {
    const own = [...written.values()].filter(
      (task) =>
        task.space === who.organizationId &&
        (task.origin === "mine"
          ? task.owner === who.email
          : task.roles === null ||
            who.manages ||
            (who.role !== null && task.roles.includes(who.role))),
    );
    const mine = own.filter((task) => task.origin === "mine");
    return [
      ...mine,
      ...own.filter((task) => task.origin === "company"),
      ...OF_THE_APP.filter((task) => task.uses?.app !== true || who.app),
    ];
  };
  const shown = (task: Task, who: TaskWho) => {
    const mayEdit = task.origin === "mine" || (task.origin === "company" && who.manages);
    return {
      id: task.id,
      origin: task.origin,
      title: task.title,
      description: task.description,
      text: task.text,
      fields: task.fields,
      uses: task.uses,
      roles: task.origin === "company" && who.manages ? task.roles : null,
      shared_with_clients: task.origin === "company" && who.manages ? false : null,
      can_edit: mayEdit,
      unavailable_reason: task.uses?.app === true && !who.app ? "off" : null,
      updated_by: null,
      updated_date: null,
    };
  };

  const read = (body: Record<string, unknown>, who: TaskWho): Task | Reply => {
    const textOf = (key: string) => {
      const value = body[key];
      return typeof value === "string" ? value.trim() : "";
    };
    for (const key of ["title", "text"])
      if (textOf(key) === "")
        return refuse(400, { errors: [{ field: key, code: "required" }], field: key });
    const company = body.scope === "space";
    if (company && !who.manages) return refuse(403);
    return {
      id: "",
      origin: company ? "company" : "mine",
      space: who.organizationId,
      owner: company ? null : who.email,
      title: textOf("title"),
      description: textOf("description"),
      text: textOf("text"),
      fields: blanksOf(textOf("text")).map((name) => ({
        name,
        label: name,
        placeholder: null,
        kind: "long_text",
        max: 8000,
        choices: null,
      })),
      uses: (body.uses ?? null) as Record<string, boolean> | null,
      roles: Array.isArray(body.roles) ? (body.roles as string[]) : null,
    };
  };

  const route = (
    method: string,
    path: string,
    body: Record<string, unknown>,
    who: TaskWho,
  ): Reply | null => {
    if (path !== "/ai/tasks" && !path.startsWith("/ai/tasks/")) return null;
    if (piece !== "on") return refuse(piece === "off" ? 404 : 403);
    if (path === "/ai/tasks" && method === "GET")
      return ok({
        tasks: seen(who).map((task) => shown(task, who)),
        can_manage: who.manages,
        can_share: false,
        roles: who.manages ? ROLES : [],
        limits: LIMITS,
      });
    if (path === "/ai/tasks" && method === "POST") {
      const task = read(body, who);
      if ("status" in task) return task;
      task.id = String(next++);
      written.set(task.id, task);
      return ok(shown(task, who));
    }
    const id = path.slice("/ai/tasks/".length);
    const found = seen(who).find((task) => task.id === id && task.origin !== "app");
    if (found === undefined) return refuse(404);
    if (found.origin === "company" && !who.manages) return refuse(403);
    if (method === "DELETE") {
      written.delete(id);
      return ok({ id, deleted: true });
    }
    const task = read(body, who);
    if ("status" in task) return task;
    if (task.origin !== found.origin)
      return refuse(400, { errors: [{ field: "scope", code: "invalid" }] });
    written.set(id, { ...task, id });
    return ok(shown({ ...task, id }, who));
  };

  /** The question of a task, as the backend writes it, and what the conversation keeps; or why not. */
  const prepare = (
    asked: unknown,
    who: TaskWho,
  ): Reply | { message: string; uses: Record<string, boolean>; used: Record<string, unknown> } => {
    const { id, values = {} } = asked as { id: string; values?: Record<string, string> };
    const task = piece === "on" ? seen(who).find((item) => item.id === id) : undefined;
    if (task === undefined) return refuse(404);
    if (task.uses?.app === true && !who.app)
      return refuse(409, { reason: "task_unavailable", why: "off" });
    const missing = task.fields.find((field) => (values[field.name] ?? "") === "");
    if (missing !== undefined)
      return refuse(400, {
        errors: [{ field: `task.values.${missing.name}`, code: "required" }],
      });
    return {
      message: task.text.replace(/\[([^[\]\n]{2,60})\]/g, (whole, name: string) => {
        return values[name] ?? whole;
      }),
      uses: task.uses ?? {},
      used: {
        id: task.id,
        title: task.title,
        values: task.fields.map((field) => ({
          label: field.label,
          value:
            field.choices?.find((choice) => choice.value === values[field.name])?.label ??
            values[field.name],
        })),
      },
    };
  };

  const control = (body: Record<string, unknown>) => {
    if (body.tasks === "on" || body.tasks === "off" || body.tasks === "not_in_plan")
      piece = body.tasks;
    return { tasks: piece };
  };

  /** The title of a task somebody wrote, for what runs by itself. */
  const titleOf = (id: string) => written.get(id)?.title;

  return { reset, route, prepare, control, titleOf, piece: () => piece };
}
