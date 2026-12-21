import "server-only";
import { getTranslations } from "next-intl/server";
import { tabsOf, type SessionContext } from "@/lib/session";
import { allNav } from "../navigation";

/**
 * The tabs of a page that a feature declares in the menu (`parent`) and the frame of the page does not draw by hand:
 * a new feature adds its tab to the account or the company without editing the frame. The same filter as the menu.
 */
export async function moreTabs(
  parent: string,
  context: SessionContext,
  drawn: readonly string[],
): Promise<{ href: string; label: string }[]> {
  const t = await getTranslations();
  return tabsOf(allNav, { id: parent }, context)
    .filter((entry) => !drawn.includes(entry.href))
    .map((entry) => ({ href: entry.href, label: t(entry.labelKey) }));
}
