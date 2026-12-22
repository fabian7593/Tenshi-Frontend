"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { can } from "@/lib/session";
import { enterCompany, requireContext } from "@/features/auth/server";
import {
  addAssignment,
  closeClient,
  createClient,
  pauseClient,
  removeAssignment,
  resumeClient,
  transferClient,
} from "../dal/clients";
import { findClient } from "../dal/team";
import { confirmsName, readWorkspaceId } from "../rules";
import type { AgencyState } from "../schemas";

const NO_PERMISSION: ErrorView = { kind: "forbidden" };
const NAME_MAX = 150;

const failed = (error: Parameters<typeof errorViewOf>[0]): AgencyState => ({
  view: errorViewOf(error),
});

const refuse = (field: string, code: string): AgencyState => ({
  view: { kind: "refused", issues: [{ field, code }] },
});

/**
 * Makes a client space with its name only (`POST /organization/clients`). At the limit of the plan the backend answers
 * `402 client_workspaces_limit` and the client of the API leaves the note that opens the "Change plan" sheet.
 */
export async function createClientAction(
  _previous: AgencyState,
  data: FormData,
): Promise<AgencyState> {
  const { session, context } = await requireContext();
  if (!can(context, "organization.client_manage")) return { view: NO_PERMISSION };
  const raw = data.get("name");
  const name = typeof raw === "string" ? raw.trim() : "";
  if (name === "") return refuse("name", "required");
  if (name.length > NAME_MAX)
    return {
      view: {
        kind: "refused",
        issues: [{ field: "name", code: "too_long", params: { max: NAME_MAX } }],
      },
    };
  const result = await createClient(session, name);
  if (!result.ok) return failed(result.error);
  revalidatePath("/org/clients");
  return { ok: true };
}

/** Assigns a person of the agency to a space (`POST .../assignments`). */
export async function assignAction(clientId: string, userId: string): Promise<AgencyState> {
  const { session, context } = await requireContext();
  if (!can(context, "organization.client_manage")) return { view: NO_PERMISSION };
  const id = readWorkspaceId(clientId);
  if (id === null || userId.trim() === "") return { view: { kind: "notFound" } };
  const result = await addAssignment(session, id, userId);
  if (!result.ok) return failed(result.error);
  revalidatePath(`/org/clients/${id}`);
  return { ok: true };
}

/** Takes the person out of the space (`DELETE .../assignments`); their sessions in it close at once. */
export async function unassignAction(clientId: string, userId: string): Promise<AgencyState> {
  const { session, context } = await requireContext();
  if (!can(context, "organization.client_manage")) return { view: NO_PERMISSION };
  const id = readWorkspaceId(clientId);
  if (id === null || userId.trim() === "") return { view: { kind: "notFound" } };
  const result = await removeAssignment(session, id, userId);
  if (!result.ok) return failed(result.error);
  revalidatePath(`/org/clients/${id}`);
  return { ok: true };
}

/**
 * Pauses or resumes a client space (`POST .../pause|resume`). A pause ends every session inside; a resume needs a free
 * client space in the plan (`402 client_workspaces_limit`: the screen offers to change the plan).
 */
export async function pauseClientAction(clientId: string, pause: boolean): Promise<AgencyState> {
  const { session, context } = await requireContext();
  if (!can(context, "organization.client_manage")) return { view: NO_PERMISSION };
  const id = readWorkspaceId(clientId);
  if (id === null) return { view: { kind: "notFound" } };
  const result = pause ? await pauseClient(session, id) : await resumeClient(session, id);
  if (!result.ok) return failed(result.error);
  revalidatePath("/org/clients", "layout");
  return { ok: true };
}

/**
 * Closes a paused client space from the agency (`DELETE /organization/delete?id=`). The typed name is checked here
 * against the real name; only a paused space is offered (the backend refuses any other).
 */
export async function closeClientAction(clientId: string, typedName: string): Promise<AgencyState> {
  const { session, context } = await requireContext();
  if (!can(context, "organization.close")) return { view: NO_PERMISSION };
  const id = readWorkspaceId(clientId);
  if (id === null) return { view: { kind: "notFound" } };
  const client = await findClient(session, id);
  if (!client.ok) return failed(client.error);
  if (client.value === null || !client.value.paused) return { view: { kind: "notFound" } };
  if (!confirmsName(typedName, client.value.name)) return refuse("confirm", "invalid");
  const result = await closeClient(session, id);
  if (!result.ok) return failed(result.error);
  revalidatePath("/org/clients", "layout");
  return redirect("/org/clients");
}

/**
 * Hands the space over to a person of the client who already joined it (chosen in a list). The typed name is checked
 * here against the real name of the space (the dialog is a comfort); the backend checks the owner, the permission and
 * that the person is a member of the space and not of the agency (`not_a_member`, `agency_member`).
 */
export async function transferClientAction(
  clientId: string,
  userId: string,
  typedName: string,
): Promise<AgencyState> {
  const { session, context } = await requireContext();
  if (!can(context, "organization.client_transfer")) return { view: NO_PERMISSION };
  const id = readWorkspaceId(clientId);
  if (id === null) return { view: { kind: "notFound" } };
  if (userId.trim() === "") return refuse("user_id", "required");
  const client = await findClient(session, id);
  if (!client.ok) return failed(client.error);
  if (client.value === null) return { view: { kind: "notFound" } };
  if (!confirmsName(typedName, client.value.name)) return refuse("confirm", "invalid");
  const result = await transferClient(session, id, userId, client.value.name);
  if (!result.ok) return failed(result.error);
  revalidatePath("/org/clients", "layout");
  return { ok: true };
}

/**
 * Enters a client space (`POST /me/organization`). A person who is no longer assigned gets `403 not_member`, which this
 * says as "you are not assigned to this client". `to` opens the space where the next step is: inviting its people.
 */
export async function enterClientAction(
  clientId: string,
  to: "home" | "invitations" = "home",
): Promise<AgencyState> {
  const { session } = await requireContext();
  const id = readWorkspaceId(clientId);
  if (id === null) return { view: { kind: "notFound" } };
  const result = await enterCompany(session, id);
  if (!result.ok) {
    const view = errorViewOf(result.error);
    return { view: view.kind === "forbidden" ? { ...view, reason: "not_assigned" } : view };
  }
  return redirect(to === "invitations" ? "/org/invitations#invite" : "/app");
}

/** "Back to the agency": enters the agency the person came from. */
export async function leaveClientAction(agencyId: string): Promise<AgencyState> {
  const { session } = await requireContext();
  const id = readWorkspaceId(agencyId);
  if (id === null) return { view: { kind: "notFound" } };
  const result = await enterCompany(session, id);
  if (!result.ok) return failed(result.error);
  return redirect("/org/clients");
}
