import { redirect } from "next/navigation";
import { requireContext } from "@/features/auth/server";
import { currentCompanySite } from "@/features/site/server";
import { landingPath } from "@/lib/session";
import { landingAt } from "@/lib/site";

/** The root only sends the person to the area that fits the role (or to sign-in, through requireContext). */
export default async function Home() {
  const [{ context }, site] = await Promise.all([requireContext(), currentCompanySite()]);
  const landing = landingPath(context);
  redirect(site === null ? landing : landingAt(landing));
}
