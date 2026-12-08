import { handleReceiptPdf } from "@/features/billing/server";

export const dynamic = "force-dynamic";

/** The PDF of a receipt, as a download (the token stays on the server). */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  return handleReceiptPdf((await context.params).id);
}
