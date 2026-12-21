import { handleUploadPart } from "@/features/uploads/server";

export const dynamic = "force-dynamic";

/** One part of an upload of the tray, on its way to the backend (the token stays on the server). */
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleUploadPart(request, (await context.params).id);
}
