import { handleMetricsCsv } from "@/features/metrics";

export async function GET(request: Request) {
  return handleMetricsCsv(new URL(request.url));
}
