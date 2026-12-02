import { redirect } from "next/navigation";
import { requireContext } from "@/features/auth/server";
import { landingPath } from "@/lib/session";

/** The root only sends the person to the area that fits the role (or to sign-in, through requireContext). */
export default async function Home() {
  const { context } = await requireContext();
  redirect(landingPath(context));
}
