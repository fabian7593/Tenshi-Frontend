import { NextResponse, type NextRequest } from "next/server";
import {
  CHANGED,
  DRAWN_FOR_HEADER,
  DRAWN_FOR_PARAM,
  isFileRoute,
  readMark,
  type Door,
} from "../drawn-for";

/** The page shown in place of a file of another company (`src/app/site-status`). */
export const CHANGED_PATH = "/site-status/changed";

/** Whom the page that asks was drawn for: a header, or part of the address when it asks for a file with a link. */
export function drawnForOf(request: NextRequest): string | null {
  const { pathname, searchParams } = request.nextUrl;
  const inAddress = isFileRoute(pathname) ? searchParams.get(DRAWN_FOR_PARAM) : null;
  return readMark(request.headers.get(DRAWN_FOR_HEADER) ?? inAddress);
}

/** The browser says it itself, and a page cannot change it. Without the header (an old browser) it counts as inside. */
export const fromOutside = (request: NextRequest): boolean =>
  ["none", "cross-site"].includes(request.headers.get("sec-fetch-site") ?? "");

/**
 * The answer to a request that may not go on, or `null` when it may (specs/110, section 20). Here, and not in each
 * action, because the proxy sees every request before any code of the app runs: an action that nobody has written yet is
 * already behind this door.
 */
export function refusalOf(
  door: Door,
  request: NextRequest,
  { requestHeaders, origin }: { requestHeaders: Headers; origin: string },
): NextResponse | null {
  if (door === "open" || door === "signed-out") return null;
  // Not the page Next.js asked for: it loads the whole address again, and the new page draws its own frame
  if (door === "new-document") return new NextResponse(null, { status: 409 });
  const { method, nextUrl } = request;
  // Asked by the code of the page (`lib/drawn-for/browser.ts`): it opens the window that says what changed
  if (request.headers.has(DRAWN_FOR_HEADER) && drawnForOf(request) !== null)
    return new NextResponse(null, { status: 409, headers: { [DRAWN_FOR_HEADER]: CHANGED } });
  // The link of a file: a page that says why there is no file
  if (method === "GET" || method === "HEAD")
    return NextResponse.rewrite(new URL(CHANGED_PATH, request.url), {
      request: { headers: requestHeaders },
    });
  // A form the browser sent before the code of the page was ready: the page is drawn again
  return NextResponse.redirect(new URL(`${nextUrl.pathname}${nextUrl.search}`, origin), 303);
}
