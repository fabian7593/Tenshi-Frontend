import type { ErrorView } from "@/lib/api-error";
import { saveResponse } from "@/lib/save-file";
import type { BoardPeriod, ExportFormat, Widget } from "./rules";

export interface DownloadRequest {
  format: ExportFormat;
  title: string;
  items: readonly Pick<Widget, "id" | "title" | "query">[];
  period: BoardPeriod | null;
}

const UNAVAILABLE: ErrorView = { kind: "unavailable" };

/** Asks the file and hands it to the browser; null when it was saved, or why not. Browser only. */
export async function downloadReport(request: DownloadRequest): Promise<ErrorView | null> {
  let response: Response;
  try {
    response = await fetch("/reports/download", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...request,
        items: request.items.map(({ id, title, query }) => ({ id, title, query })),
      }),
    });
  } catch {
    return UNAVAILABLE;
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { view?: ErrorView } | null;
    return body?.view ?? (response.status === 403 ? { kind: "forbidden" } : UNAVAILABLE);
  }
  await saveResponse(response, `report.${request.format}`);
  return null;
}
