import { notFound } from "next/navigation";
import {
  NAV_AREAS,
  canOpen,
  isEntryVisible,
  type NavArea,
  type SessionContext,
} from "@/lib/session";
import { allNav } from "../navigation";
import { AreaHome, NoAccess } from "./components/area-home";
import { firstStepOf } from "./first-step";

const isArea = (value: string): value is NavArea =>
  (NAV_AREAS as readonly string[]).includes(value);

/**
 * One page for every route of the shell. The answer follows the same filter as the menu, so a hidden entry is a
 * closed door: an area the role does not include gives "no access"; a path nothing declares gives "not found".
 */
export function AreaPage({
  area,
  path,
  context,
}: {
  area: string;
  path: readonly string[];
  context: SessionContext;
}) {
  if (!isArea(area)) notFound();
  const home = allNav.find((entry) => entry.href === `/${area}`);
  if (home === undefined) notFound();
  if (!isEntryVisible(home, context)) return <NoAccess />;
  if (path.length > 0) {
    const href = `/${area}/${path.join("/")}`;
    const declared = allNav.some(
      (entry) => href === entry.href || href.startsWith(`${entry.href}/`),
    );
    if (!declared || href === home.href) notFound();
    if (!canOpen(allNav, context, href)) return <NoAccess />;
    notFound(); // declared and allowed, but this phase has no screen for it yet
  }
  return <AreaHome area={area} name={context.user.name} first={firstStepOf(area, context)} />;
}
