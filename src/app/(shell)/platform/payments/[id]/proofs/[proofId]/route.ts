import { handleAdminProof } from "@/features/billing/server";

export const dynamic = "force-dynamic";

/** The file of a receipt a customer uploaded for a transfer, for the platform (the token stays on the server). */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; proofId: string }> },
) {
  const { id, proofId } = await context.params;
  return handleAdminProof(id, proofId);
}
