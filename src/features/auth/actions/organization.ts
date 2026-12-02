"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { readSession } from "@/lib/session/server";
import { writeSessionCookie } from "@/lib/session/write";
import { createSessionData } from "@/lib/session/payload";
import { enterOrganization } from "../dal/organizations";

/** Organization switcher: the backend answers new tokens and the cookie is replaced. */
export async function switchOrganizationAction(organizationId: string): Promise<void> {
  const parsed = z.string().min(1).max(64).safeParse(organizationId);
  const session = await readSession();
  if (!parsed.success || session === null) return redirect("/sign-in");
  const result = await enterOrganization(session, parsed.data);
  if (!result.ok) return redirect("/app");
  const next = createSessionData(result.value, Date.now(), session.locale);
  await writeSessionCookie({ ...next, created: session.created });
  return redirect("/app");
}
