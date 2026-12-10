import { handleTabIcon } from "@/features/branding/server";

/** The icon of the browser tab: the app's, or the one of the company at its own domain. */
export async function GET(): Promise<Response> {
  return handleTabIcon();
}
