import "server-only";
import { z } from "zod";
import { envelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import {
  TASK_FIELD_KINDS,
  TASK_ORIGINS,
  type TaskDraft,
  type TasksView,
  type TaskView,
} from "../tasks-rules";

/**
 * Step 5c, the tasks in cards (backend 3.1.24): the ones this person may use (`GET /ai/tasks`: mine, of the company for
 * their role, of its agency and of the app), and writing one (`POST`, `PUT` and `DELETE /ai/tasks/:id`; the ones of the
 * company need `ai.tasks`). Using one is asking it in the chat (`POST /ai/chat { task }`, dal/chat.ts).
 */

const taskWire = z.object({
  id: z.string(),
  origin: z.enum(TASK_ORIGINS),
  title: z.string(),
  description: z.string(),
  text: z.string(),
  fields: z.array(
    z.object({
      name: z.string(),
      label: z.string(),
      placeholder: z.string().nullish(),
      kind: z.enum(TASK_FIELD_KINDS),
      max: z.number(),
      choices: z.array(z.object({ value: z.string(), label: z.string() })).nullish(),
    }),
  ),
  uses: z
    .object({
      sources: z.boolean().optional(),
      general: z.boolean().optional(),
      web: z.boolean().optional(),
      app: z.boolean().optional(),
    })
    .nullish(),
  roles: z.array(z.string()).nullish(),
  shared_with_clients: z.boolean().nullish(),
  can_edit: z.boolean(),
  unavailable_reason: z.string().nullish(),
});

const viewWire = z.object({
  tasks: z.array(taskWire),
  can_manage: z.boolean(),
  can_share: z.boolean(),
  roles: z.array(z.object({ code: z.string(), name: z.string() })),
  limits: z.object({
    title: z.number(),
    description: z.number(),
    text: z.number(),
    blanks: z.number(),
  }),
});

const taskOf = (wire: z.infer<typeof taskWire>): TaskView => ({
  id: wire.id,
  origin: wire.origin,
  title: wire.title,
  description: wire.description,
  text: wire.text,
  fields: wire.fields.map((field) => ({
    name: field.name,
    label: field.label,
    placeholder: field.placeholder ?? null,
    kind: field.kind,
    max: field.max,
    choices: field.choices ?? null,
  })),
  uses: wire.uses ?? null,
  roles: wire.roles ?? null,
  sharedWithClients: wire.shared_with_clients === true,
  canEdit: wire.can_edit,
  unavailable: wire.unavailable_reason ?? null,
});

/** `GET /ai/tasks`. */
export async function getTasks(session: SessionData): Promise<Result<TasksView, ApiError>> {
  const result = await tenshi().request({
    path: "/ai/tasks",
    accessToken: session.at,
    schema: envelope(viewWire),
  });
  if (!result.ok) return result;
  const wire = result.value.data;
  return ok({
    tasks: wire.tasks.map(taskOf),
    canManage: wire.can_manage,
    canShare: wire.can_share,
    roles: wire.roles,
    limits: wire.limits,
  });
}

/** `POST /ai/tasks`, or `PUT /ai/tasks/:id` (the whole task again): its id. */
export async function saveTask(
  session: SessionData,
  id: string | null,
  draft: TaskDraft,
): Promise<Result<string, ApiError>> {
  const result = await tenshi().request({
    method: id === null ? "POST" : "PUT",
    path: id === null ? "/ai/tasks" : `/ai/tasks/${encodeURIComponent(id)}`,
    accessToken: session.at,
    body: {
      scope: draft.scope,
      title: draft.title,
      description: draft.description,
      text: draft.text,
      uses: draft.uses,
      ...(draft.scope === "space" ? { roles: draft.roles } : {}),
      ...(draft.sharedWithClients === null ? {} : { shared_with_clients: draft.sharedWithClients }),
    },
    schema: envelope(z.object({ id: z.string() })),
  });
  return result.ok ? ok(result.value.data.id) : result;
}

/** `DELETE /ai/tasks/:id`: the conversations that used it keep its title. */
export async function deleteTask(
  session: SessionData,
  id: string,
): Promise<Result<null, ApiError>> {
  const result = await tenshi().request({
    method: "DELETE",
    path: `/ai/tasks/${encodeURIComponent(id)}`,
    accessToken: session.at,
  });
  return result.ok ? ok(null) : result;
}
