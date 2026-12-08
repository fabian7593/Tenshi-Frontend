import { handleProofUpload } from "@/features/billing/server";

export const dynamic = "force-dynamic";

/** The receipt of a payment made by hand: one file, sent by the page and passed on to the backend. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleProofUpload(request, (await context.params).id);
}
