import { handleSourceUpload } from "@/features/ai/server";

export const dynamic = "force-dynamic";

/** A file added to the sources of the space (the session decides whose; the token never reaches the browser). */
export async function POST(request: Request) {
  return handleSourceUpload(request);
}
