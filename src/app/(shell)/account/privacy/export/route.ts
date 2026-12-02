import { handleExport } from "@/features/account/server";

export const dynamic = "force-dynamic";

/** Download of the user's own data (the session decides whose). */
export async function GET() {
  return handleExport();
}
