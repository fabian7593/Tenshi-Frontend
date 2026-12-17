import { handleReportDownload } from "@/features/reports/server";

export const dynamic = "force-dynamic";

/** A dashboard or a chart as a file (the session decides what is in it; the token never reaches the browser). */
export async function POST(request: Request) {
  return handleReportDownload(request);
}
