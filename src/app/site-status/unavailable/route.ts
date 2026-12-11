import { handleUnavailable } from "@/features/site/server";

export const dynamic = "force-dynamic";

/** The page the proxy shows when the backend does not say whose address this is (`lib/proxy/handler.ts`). */
export async function GET(): Promise<Response> {
  return handleUnavailable();
}
