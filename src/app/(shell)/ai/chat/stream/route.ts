import { handleChatStream } from "@/features/ai/server";

export const dynamic = "force-dynamic";

/** The live answer of the chat (the session decides whose; the token never reaches the browser). */
export async function POST(request: Request) {
  return handleChatStream(request);
}
