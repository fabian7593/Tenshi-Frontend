import { handleSearch } from "@/features/ai-search/server";

export const dynamic = "force-dynamic";

/** The search by meaning of Ctrl+K (the session decides; the token never reaches the browser). */
export async function POST(request: Request) {
  return handleSearch(request);
}
