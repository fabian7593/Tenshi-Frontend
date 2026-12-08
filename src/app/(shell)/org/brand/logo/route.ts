import { handleLogoUpload } from "@/features/branding/server";

export const dynamic = "force-dynamic";

/** The logo of the company: one file, sent by the page and passed on to the backend. */
export async function POST(request: Request) {
  return handleLogoUpload(request);
}
