import { handleRunEvents } from "@/features/ai/server";

export const dynamic = "force-dynamic";

/** The progress of a run of an agent, live (the session decides whose; the token never reaches the browser). */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handleRunEvents(request, (await params).id);
}
