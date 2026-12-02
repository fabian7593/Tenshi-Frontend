import { handleOAuthCallback } from "@/features/auth/server";

/** Where the backend sends the browser after the provider (set `OAUTH.FRONTEND_REDIRECT_URL` to this address). */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleOAuthCallback(request);
}
