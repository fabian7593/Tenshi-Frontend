import { handleImportErrors } from "@/features/imports/server";

export const dynamic = "force-dynamic";

/** The rows with errors of an import, as a CSV file to fix and import again (the token stays on the server). */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  return handleImportErrors((await context.params).id);
}
