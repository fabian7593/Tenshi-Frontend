"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { readSession } from "@/lib/session/server";
import { enterCompany } from "../dal/enter-company";

/** Organization switcher: the backend answers new tokens and the cookie is replaced. */
export async function switchOrganizationAction(organizationId: string): Promise<void> {
  const parsed = z.string().min(1).max(64).safeParse(organizationId);
  const session = await readSession();
  if (!parsed.success || session === null) return redirect("/sign-in");
  // A failed switch (the company closed, the person was removed) keeps the session as it was
  await enterCompany(session, parsed.data);
  return redirect("/app");
}
