import { notFound, redirect } from "next/navigation";
import {
  NAV_AREAS,
  canOpen,
  isEntryVisible,
  landingPath,
  type NavArea,
  type SessionContext,
} from "@/lib/session";
import { allNav } from "../navigation";
import type { SessionData } from "@/lib/session/payload";
import { AreaHome, NoAccess } from "./components/area-home";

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
  session,
}: {
  area: string;
  path: readonly string[];
  context: SessionContext;
  session: SessionData;
}) {
  if (!isArea(area)) notFound();
  const home = allNav.find((entry) => entry.href === `/${area}`);
  if (home === undefined) notFound();
  if (!isEntryVisible(home, context)) {
    // The start page of who runs the platform is another one: an old link or a form that ends in `/app` still arrives
    if (area === "app" && path.length === 0) redirect(landingPath(context));
    return <NoAccess />;
  }
  if (path.length > 0) {
    const href = `/${area}/${path.join("/")}`;
    const declared = allNav.some(
      (entry) => href === entry.href || href.startsWith(`${entry.href}/`),
    );
    if (!declared || href === home.href) notFound();
    if (!canOpen(allNav, context, href)) return <NoAccess />;
    notFound(); // declared and allowed, but this phase has no screen for it yet
  }
  // The company and the account have a page of their own, before this one
  if (area !== "app" && area !== "platform") notFound();
  return <AreaHome area={area} context={context} session={session} />;
}
