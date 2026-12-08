import { handleLogoFile } from "@/features/branding/server";

export const dynamic = "force-dynamic";

/** The logo of a company, for anyone: the pages keep `img-src 'self'` and never load an image from the backend. */
export async function GET(_request: Request, context: { params: Promise<{ file: string }> }) {
  return handleLogoFile((await context.params).file);
}
