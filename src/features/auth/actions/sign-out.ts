"use server";

import { redirect } from "next/navigation";
import { readSession } from "@/lib/session/server";
import { clearSessionCookie } from "@/lib/session/write";
import { logout, logoutAll } from "../dal/sign-out";
import { visitorIp } from "./session";

/** `POST /auth/logout`, then the cookie is cleared even when the backend does not answer. */
export async function signOutAction(): Promise<void> {
  const session = await readSession();
  if (session !== null) await logout(session, await visitorIp());
  await clearSessionCookie();
  redirect("/sign-in");
}

/** "Sign out everywhere": `POST /auth/logout_all` ends every session of the user. */
export async function signOutEverywhereAction(): Promise<void> {
  const session = await readSession();
  if (session !== null) await logoutAll(session, await visitorIp());
  await clearSessionCookie();
  redirect("/sign-in");
}
