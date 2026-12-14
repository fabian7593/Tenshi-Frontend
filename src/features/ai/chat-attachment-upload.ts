import "server-only";
import { can } from "@/lib/session";
import { CONVERSATION_ID } from "./chat-rules";
import { addAttachment, createConversation } from "./dal/chat";
import { failedResponse, receiveFile, status, textOf, uploadForText } from "./upload-file";

/**
 * `POST /ai/chat/attachments`: one file (field `file`, multipart) attached to a conversation of mine (field
 * `conversationId`; without it a new conversation is made, named after the file). A text file is attached at once; a
 * PDF or a Word file is uploaded and its text extracted by the queue, and the chat attaches it when it is done
 * (`attachExtractedAction`). Only that conversation reads it, and it never counts in the limits of the sources.
 */
export async function handleAttachmentUpload(request: Request): Promise<Response> {
  const received = await receiveFile(request);
  if (received instanceof Response) return received;
  if (!can(received.context, "ai.create")) return status(403);
  const given = received.form.get("conversationId");
  const conversationId = typeof given === "string" && given !== "" ? given : null;
  if (conversationId !== null && !CONVERSATION_ID.test(conversationId)) return status(400);
  if (received.kind === "extracted") return uploadForText(received);
  const text = await textOf(received.file);
  if (text === null) return status(400);
  let id = conversationId;
  if (id === null) {
    const made = await createConversation(received.session, received.name);
    if (!made.ok) return failedResponse(made.error);
    id = made.value.id;
  }
  const added = await addAttachment(received.session, id, { name: received.name, text });
  return added.ok
    ? Response.json({ ok: true, conversationId: id, attachment: added.value })
    : failedResponse(added.error);
}
