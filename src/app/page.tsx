import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireContext } from "@/features/auth/server";
import { LandingPage } from "@/features/landing";
import { landingPageMetadata, showsLanding } from "@/features/landing/server";
import { currentCompanySite } from "@/features/site/server";
import { landingPath } from "@/lib/session";
import { landingAt } from "@/lib/site";

export const generateMetadata = (): Promise<Metadata> => landingPageMetadata();

/**
 * The root shows the landing to a visitor without a session, when the project has one (`LANDING`). Anybody else goes to
 * the area that fits the role (or to sign-in, through requireContext).
 */
export default async function Home() {
  if (await showsLanding()) return <LandingPage />;
  const [{ context }, site] = await Promise.all([requireContext(), currentCompanySite()]);
  const landing = landingPath(context);
  redirect(site === null ? landing : landingAt(landing));
}
