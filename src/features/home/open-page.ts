import "server-only";
import { notFound } from "next/navigation";
import { canOpen, moduleOffAt } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { allNav } from "../navigation";

/**
 * The session and context for a page, or `null` when the menu would not show it to this user (the same filter as the
 * menu): the page answers "no access". Hiding is comfort; this is the closed door. A page of a module that is off in
 * the project does not exist: 404 (spec 130, rule 1).
 */
export async function openPage(href: string) {
  const access = await requireContext();
  if (moduleOffAt(allNav, access.context, href)) notFound();
  return canOpen(allNav, access.context, href) ? access : null;
}
