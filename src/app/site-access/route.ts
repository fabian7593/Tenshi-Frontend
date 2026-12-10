import { handleSiteAccess } from "@/features/auth/server";

/** Puts a session in the company of this address, or closes it (see `features/auth/site-landing.ts`). */
export async function GET(): Promise<Response> {
  return handleSiteAccess();
}
