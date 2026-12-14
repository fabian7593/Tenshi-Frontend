import "server-only";
import { revalidatePath } from "next/cache";
import { addSource } from "./dal/sources";
import { failedResponse, receiveFile, status, textOf, uploadForText } from "./upload-file";

/**
 * `POST /ai/sources/upload`: one file in the field `file` (multipart), added to the sources of the space. It goes up
 * through the web so the token never reaches the browser. A text file (TXT, Markdown) is added at once; a PDF or a
 * Word file is uploaded and its text extracted by the queue: the answer says the extraction, and the page adds it when
 * it is done. The backend judges the permissions, the limits of the plan and the type of the file.
 */
export async function handleSourceUpload(request: Request): Promise<Response> {
  const received = await receiveFile(request);
  if (received instanceof Response) return received;
  if (received.kind === "extracted") return uploadForText(received);
  const text = await textOf(received.file);
  if (text === null) return status(400);
  const added = await addSource(received.session, { name: received.name, text });
  if (!added.ok) return failedResponse(added.error);
  revalidatePath("/ai/sources");
  return Response.json({ ok: true, added: added.value });
}
