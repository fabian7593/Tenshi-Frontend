import "server-only";
import { canOpen } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { allNav } from "../navigation";

/**
 * The session and context for a page, or `null` when the menu would not show it to this user (the same filter as the
 * menu): the page answers "no access". Hiding is comfort; this is the closed door.
 */
export async function openPage(href: string) {
  const access = await requireContext();
  return canOpen(allNav, access.context, href) ? access : null;
}
