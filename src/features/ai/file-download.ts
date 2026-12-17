import "server-only";
import { errorViewOf } from "@/lib/api-error";
import { hasModule } from "@/lib/session";
import { readSession } from "@/lib/session/server";
import { loadSessionContext } from "@/features/auth/server";
import { guardSameSite } from "@/features/site/server";
import { CONVERSATION_ID } from "./chat-rules";
import { downloadFile } from "./dal/files";
import { status } from "./upload-file";

/**
 * `POST /ai/sources/file?id=&conversation=`: the file of a source, or of an attachment of a conversation of mine. The
 * backend decides who may take it (`rag.download` in a company; only the owner of the conversation) and writes it in the
 * audit log; the token never reaches the browser and nothing is kept here.
 */
export async function handleFileDownload(request: Request): Promise<Response> {
  const refused = await guardSameSite(request);
  if (refused !== null) return refused;
  const session = await readSession();
  if (session === null) return status(401);
  const context = await loadSessionContext(session);
  if (!context.ok) return status(503);
  if (!hasModule(context.value, "rag")) return status(404);
  const query = new URL(request.url).searchParams;
  const id = Number(query.get("id"));
  const conversationId = query.get("conversation");
  if (!Number.isInteger(id) || id < 1) return status(400);
  if (conversationId !== null && !CONVERSATION_ID.test(conversationId)) return status(400);
  const file = await downloadFile(session, { id, conversationId });
  if (!file.ok) {
    const code = file.error.kind === "http" ? file.error.status : 503;
    return Response.json({ view: errorViewOf(file.error) }, { status: code });
  }
  return new Response(new Uint8Array(file.value.bytes), {
    headers: {
      // Always a file to save, never a page of this site
      "content-type": "application/octet-stream",
      "content-disposition": file.value.disposition?.startsWith("attachment")
        ? file.value.disposition
        : "attachment",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
