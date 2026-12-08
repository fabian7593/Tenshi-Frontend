import { handleAdminReceiptPdf } from "@/features/billing/server";

export const dynamic = "force-dynamic";

/** The PDF of the receipt of a payment, as a download for the platform (the token stays on the server). */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  return handleAdminReceiptPdf((await context.params).id);
}
