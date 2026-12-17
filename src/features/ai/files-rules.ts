/**
 * The files the AI reads, seen by a person (3.1.27): a source of the space, or an attachment of a conversation of mine.
 */

/** Which file: the id of a source, or the one of an attachment with its conversation. */
export interface FileRef {
  id: number;
  conversationId: string | null;
  name: string;
}

/** `GET …/text`: what the AI reads of a file. */
export interface FileText {
  kind: "pdf" | "docx" | "text";
  text: string;
  /** Only the first characters came: the rest is in the file. */
  cut: boolean;
  /** In a company the file itself needs the permission `rag.download`. */
  canDownload: boolean;
}

/** The address of this web that downloads a file (the token never reaches the browser). */
export function fileHref(file: Pick<FileRef, "id" | "conversationId">): string {
  const query = new URLSearchParams({ id: String(file.id) });
  if (file.conversationId !== null) query.set("conversation", file.conversationId);
  return `/ai/sources/file?${query.toString()}`;
}
