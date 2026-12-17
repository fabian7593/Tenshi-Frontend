import { handleFileDownload } from "@/features/ai/server";

export const dynamic = "force-dynamic";

/** The file of a source or of an attachment of mine (the session decides; the token never reaches the browser). */
export async function POST(request: Request) {
  return handleFileDownload(request);
}
