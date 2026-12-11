import { handleGoBack, handleWhoIsSignedIn } from "@/features/organizations/server";

export const dynamic = "force-dynamic";

/** Whether the page that asks is still of whoever is signed in, and if not, what changed. */
export async function GET(request: Request): Promise<Response> {
  return handleWhoIsSignedIn(request);
}

/** Puts the session back in the company of the page that asks. */
export async function POST(request: Request): Promise<Response> {
  return handleGoBack(request);
}
