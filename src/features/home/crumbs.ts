import { getTranslations } from "next-intl/server";
import type { Crumbs } from "@/components/ui";
import { allNav } from "@/features/navigation";

/**
 * Trail of a page for the breadcrumb, built from the `nav.ts` entries: Area, Section, Page. `href` is the section
 * (the entry the page belongs to); `last` is the own title of a detail page (the name of the user or the role). Without
 * `last` the section itself is the current page.
 */
export async function pageCrumbs(href: string, last?: string): Promise<Crumbs> {
  const t = await getTranslations();
  const entry = [...allNav]
    .filter((e) => href === e.href || href.startsWith(`${e.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
  const label = t("shell.breadcrumb");
  if (entry === undefined) return { label, items: last === undefined ? [] : [{ label: last }] };
  const home = allNav.find((e) => e.id === `${entry.area}.home`);
  const items: { label: string; href?: string }[] = [];
  const sectionIsHome = home === undefined || home.id === entry.id;
  const areaLabel = sectionIsHome ? t(entry.labelKey) : t(`shell.areas.${entry.area}`);
  items.push({ label: areaLabel, href: home?.href ?? entry.href });
  if (!sectionIsHome) items.push({ label: t(entry.labelKey), href: entry.href });
  if (last !== undefined) items.push({ label: last });
  const parent = items.length > 1 ? items[items.length - 2] : undefined;
  return {
    label,
    items,
    ...(parent === undefined ? {} : { backLabel: t("shell.backTo", { name: parent.label }) }),
  };
}
