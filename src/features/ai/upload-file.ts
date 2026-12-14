import "server-only";
import { errorViewOf } from "@/lib/api-error";
import { hasModule } from "@/lib/session";
import type { SessionContext } from "@/lib/session";
import type { SessionData } from "@/lib/session/payload";
import { readSession } from "@/lib/session/server";
import { loadSessionContext } from "@/features/auth/server";
import { guardSameSite } from "@/features/site/server";
import { sendSourceFile, startExtraction } from "./dal/sources";
import { fileKindOf, SOURCE_NAME_MAX, SOURCE_ROUTE_CEILING, type FileKind } from "./sources-rules";

/**
 * What the routes that take one file for the AI share (a source of the space, an attachment of a conversation): the
 * checks before the body is read, the file of the field `file` (multipart), and the way a PDF or a Word file goes up with
 * tus and has its text extracted. The token never reaches the browser; the backend judges the rest.
 */

export const status = (code: number): Response => new Response(null, { status: code });

/** A file that passed the checks, with who sent it and the other fields of the form. */
export interface ReceivedFile {
  session: SessionData;
  context: SessionContext;
  form: FormData;
  file: File;
  name: string;
  kind: FileKind;
}

/** Reads the file of [request], or answers why not (403 another site, 401, 411, 413, 404 without the AI, 400, 415). */
export async function receiveFile(request: Request): Promise<ReceivedFile | Response> {
  const refused = await guardSameSite(request);
  if (refused !== null) return refused;
  const session = await readSession();
  if (session === null) return status(401);
  // The size is checked before the body is read; a body without its length (chunked) could be read without a limit
  const rawLength = request.headers.get("content-length");
  const declared = rawLength === null ? Number.NaN : Number(rawLength);
  if (!Number.isSafeInteger(declared) || declared < 0) return status(411);
  if (declared > SOURCE_ROUTE_CEILING + 64 * 1024) return status(413);
  const context = await loadSessionContext(session);
  if (!context.ok) return status(503);
  if (!hasModule(context.value, "ai")) return status(404);
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return status(400);
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0 || file.size > SOURCE_ROUTE_CEILING)
    return status(400);
  const name = file.name.trim().slice(0, SOURCE_NAME_MAX);
  const kind = fileKindOf(name);
  if (name === "" || kind === null) return status(415);
  return { session, context: context.value, form, file, name, kind };
}

/** The text of a TXT or Markdown file, or null when it has none. */
export async function textOf(file: File): Promise<string | null> {
  const text = new TextDecoder("utf-8").decode(await file.arrayBuffer()).replace(/^\uFEFF/, "");
  return text.trim() === "" ? null : text;
}

/** A PDF or a Word file goes up with tus and the queue starts reading its text: the answer says the extraction. */
export async function uploadForText(received: ReceivedFile): Promise<Response> {
  const uploaded = await sendSourceFile(received.session, {
    name: received.name,
    type: received.file.type,
    bytes: new Uint8Array(await received.file.arrayBuffer()),
  });
  const extraction = uploaded.ok
    ? await startExtraction(received.session, uploaded.value)
    : uploaded;
  return extraction.ok
    ? Response.json({ ok: true, extraction: extraction.value })
    : failedResponse(extraction.error);
}

/** A refusal of the backend, in words for the page (`{ view }` with its status). */
export function failedResponse(error: Parameters<typeof errorViewOf>[0]): Response {
  if (error.kind !== "http") return status(503);
  return Response.json({ view: errorViewOf(error) }, { status: error.status });
}
