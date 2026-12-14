import "server-only";
import { revalidatePath } from "next/cache";
import { errorViewOf } from "@/lib/api-error";
import { hasModule } from "@/lib/session";
import { readSession } from "@/lib/session/server";
import { loadSessionContext } from "@/features/auth/server";
import { guardSameSite } from "@/features/site/server";
import { addSource, sendSourceFile, startExtraction } from "./dal/sources";
import { fileKindOf, SOURCE_NAME_MAX, SOURCE_ROUTE_CEILING } from "./sources-rules";

/**
 * `POST /ai/sources/upload`: one file in the field `file` (multipart), added to the sources of the space. It goes up
 * through the web so the token never reaches the browser. A text file (TXT, Markdown) is added at once; a PDF or a
 * Word file is uploaded and its text extracted by the queue: the answer says the extraction, and the page adds it when
 * it is done. The backend judges the permissions, the limits of the plan and the type of the file.
 */

const status = (code: number): Response => new Response(null, { status: code });

export async function handleSourceUpload(request: Request): Promise<Response> {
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
  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get("file");
  } catch {
    return status(400);
  }
  if (!(file instanceof File) || file.size === 0 || file.size > SOURCE_ROUTE_CEILING)
    return status(400);
  const name = file.name.trim().slice(0, SOURCE_NAME_MAX);
  const kind = fileKindOf(name);
  if (name === "" || kind === null) return status(415);

  if (kind === "text") {
    const text = new TextDecoder("utf-8").decode(await file.arrayBuffer()).replace(/^\uFEFF/, "");
    if (text.trim() === "") return status(400);
    const added = await addSource(session, { name, text });
    if (added.ok) {
      revalidatePath("/ai/sources");
      return Response.json({ ok: true, added: added.value });
    }
    return failed(added.error);
  }
  const uploaded = await sendSourceFile(session, {
    name,
    type: file.type,
    bytes: new Uint8Array(await file.arrayBuffer()),
  });
  const extraction = uploaded.ok ? await startExtraction(session, uploaded.value) : uploaded;
  return extraction.ok
    ? Response.json({ ok: true, extraction: extraction.value })
    : failed(extraction.error);
}

function failed(error: Parameters<typeof errorViewOf>[0]): Response {
  if (error.kind !== "http") return status(503);
  return Response.json({ view: errorViewOf(error) }, { status: error.status });
}
