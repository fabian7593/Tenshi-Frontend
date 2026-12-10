import { connection } from "next/server";
import { notFound } from "next/navigation";
import { currentSite } from "@/features/site/server";

/**
 * The proxy shows this page in place of any page when the backend does not say whose address this is and nothing was
 * saved: the usual error page. Asked for by hand at an address that works, it does not exist.
 */
export default async function SiteUnavailable(): Promise<never> {
  await connection();
  if ((await currentSite()).kind !== "unavailable") notFound();
  throw new Error("The backend did not say whose address this is");
}
