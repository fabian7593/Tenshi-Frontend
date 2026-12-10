import { handlePadlockQuestion } from "@/features/site/server";

export const dynamic = "force-dynamic";

/** The question of the server in front of the app before it gets the padlock of a name (specs/020-security.md, section 8). */
export async function GET(request: Request): Promise<Response> {
  return handlePadlockQuestion(request);
}
