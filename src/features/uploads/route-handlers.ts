import "server-only";
import { guardSameSite } from "@/features/site/server";
import { readSession } from "@/lib/session/server";
import { sendTusPart } from "./dal/uploads";
import { MAX_PART_BYTES, TUS_ID } from "./rules";

const status = (code: number): Response => new Response(null, { status: code });

/**
 * `PATCH /uploads/files/{id}`: one part of an upload of the tray (bytes, so it cannot go through an action), from the
 * offset in `x-upload-offset`. It goes on to the backend with the token of the session; the answer is the new offset.
 */
export async function handleUploadPart(request: Request, rawId: string): Promise<Response> {
  // A part of an upload is a PATCH (the offset of the protocol of resumable uploads); the same site only, as a POST
  const refused = await guardSameSite(request, "PATCH");
  if (refused !== null) return refused;
  const session = await readSession();
  if (session === null) return status(401);
  if (!TUS_ID.test(rawId)) return status(404);
  const offset = Number(request.headers.get("x-upload-offset"));
  if (!Number.isSafeInteger(offset) || offset < 0) return status(400);
  // The size is checked before the body is read; a body without its length could be read without a limit
  const declared = Number(request.headers.get("content-length") ?? Number.NaN);
  if (!Number.isSafeInteger(declared) || declared < 1) return status(411);
  if (declared > MAX_PART_BYTES) return status(413);
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await request.arrayBuffer());
  } catch {
    return status(400);
  }
  if (bytes.byteLength !== declared) return status(400);
  const result = await sendTusPart(session, rawId, offset, bytes);
  if (result.ok) return Response.json({ offset: result.value });
  if (result.error.kind !== "http") return status(503);
  // 409: the server has another offset (the tray asks it again); 404/410: the upload is gone; 413: too big
  const code = result.error.status;
  return status([404, 409, 410, 413].includes(code) ? code : code >= 500 ? 502 : 400);
}
