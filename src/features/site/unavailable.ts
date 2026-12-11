import "server-only";
import { headers } from "next/headers";
import { getLocale, getTranslations } from "next-intl/server";
import { NONCE_HEADER } from "@/lib/security/nonce";
import { currentSite } from "./server";

/** Seconds a machine waits before it asks again: a window of the budget of made-up names (`lib/site/cache.ts`). */
const RETRY_AFTER = "5";

const STYLE = `:root{color-scheme:light dark}
body{margin:0;min-height:100dvh;display:grid;place-items:center;font:16px/1.5 system-ui,sans-serif;text-align:center}
main{max-width:26rem;padding:1.5rem}
h1{font-size:1.25rem;margin:0 0 .5rem}
p{margin:0 0 1.5rem}
a{display:inline-block;padding:.65rem 1.25rem;border:1px solid;border-radius:.5rem;color:inherit;font-weight:600;text-decoration:none}`;

const escapeHtml = (text: string): string =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

/**
 * What the proxy shows in place of any page when the backend does not say whose address this is and nothing was saved.
 * Written by hand, and not a page of the app, because a page cannot answer 503: a search engine and the watcher of a
 * server must read "try again", not "this is broken" (500). It names nobody, since nobody knows whose it is. Asked for by
 * hand at an address that works, it does not exist.
 */
export async function handleUnavailable(): Promise<Response> {
  const noStore = { "cache-control": "no-store" };
  if ((await currentSite()).kind !== "unavailable")
    return new Response(null, { status: 404, headers: noStore });
  const [locale, errors, common, requestHeaders] = await Promise.all([
    getLocale(),
    getTranslations("errors"),
    getTranslations("common"),
    headers(),
  ]);
  const title = escapeHtml(errors("loadFailedTitle"));
  const page = `<!DOCTYPE html>
<html lang="${escapeHtml(locale)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${title}</title>
<style nonce="${escapeHtml(requestHeaders.get(NONCE_HEADER) ?? "")}">${STYLE}</style>
</head>
<body>
<main>
<h1>${title}</h1>
<p>${escapeHtml(errors("loadFailedBody"))}</p>
<a href="">${escapeHtml(common("tryAgain"))}</a>
</main>
</body>
</html>`;
  return new Response(page, {
    status: 503,
    headers: { ...noStore, "content-type": "text/html; charset=utf-8", "retry-after": RETRY_AFTER },
  });
}
