import type { NextRequest } from "next/server";
import { refreshTokens } from "@/features/auth/server";
import { getConfig } from "@/lib/config/server";
import { handleProxy } from "@/lib/proxy";
import { generateNonce } from "@/lib/security/nonce";
import { createRenewer } from "@/lib/session/renew";
import { offeredProviders } from "@/features/billing/server";
import { siteOfRequest } from "@/features/site/server";
import { embedPolicyOf } from "@/features/customer-chat/proxy";
import { frontendConfig } from "../tenshi-web.config";

const renewer = createRenewer({ refresh: refreshTokens });

/** Nonce and security headers, session renewal and the locale cookie. No interface. */
export async function proxy(request: NextRequest) {
  return handleProxy(request, {
    config: getConfig(),
    renewer,
    now: Date.now,
    nonce: generateNonce,
    providers: offeredProviders,
    site: siteOfRequest,
    embed: embedPolicyOf,
    landing: frontendConfig.LANDING.ENABLED,
  });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
