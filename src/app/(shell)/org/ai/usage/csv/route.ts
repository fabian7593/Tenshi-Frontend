import { handleUsageCsv } from "@/features/ai-usage/server";

export async function GET(request: Request) {
  return handleUsageCsv(new URL(request.url), "organization");
}
