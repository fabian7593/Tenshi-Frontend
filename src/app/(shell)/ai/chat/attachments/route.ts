import { handleAttachmentUpload } from "@/features/ai/server";

export const dynamic = "force-dynamic";

/** A file attached to a conversation of mine (the session decides whose; the token never reaches the browser). */
export async function POST(request: Request) {
  return handleAttachmentUpload(request);
}
