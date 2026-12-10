import "server-only";
import { headers } from "next/headers";
import { getConfig } from "@/lib/config/server";
import { clientIpFrom } from "@/lib/security/client-ip";

/** IP of the visitor for the rate limits of the backend (see TENSHI_FRONTEND_TRUSTED_PROXY_HOPS). */
export async function visitorIp(): Promise<string | undefined> {
  return clientIpFrom(await headers(), getConfig().trustedProxyHops);
}
