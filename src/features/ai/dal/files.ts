import "server-only";
import { z } from "zod";
import { envelope, tenshi, type ApiError } from "@/lib/tenshi";
import { ok, type Result } from "@/lib/result";
import type { SessionData } from "@/lib/session/payload";
import type { FileRef, FileText } from "../files-rules";
import { SOURCE_ROUTE_CEILING } from "../sources-rules";

type Which = Pick<FileRef, "id" | "conversationId">;

/** A file of the AI, as the backend keeps it. */
export interface AiFile {
  bytes: Uint8Array;
  contentType: string;
  disposition: string | null;
}

const DOWNLOAD_TIMEOUT_MS = 60_000;
/** A little more than the largest file the web takes in. */
const FILE_MAX_BYTES = SOURCE_ROUTE_CEILING + 1024 * 1024;

const pathOf = ({ id, conversationId }: Which): string =>
  conversationId === null
    ? `/rag/documents/${id}`
    : `/ai/conversations/${encodeURIComponent(conversationId)}/attachments/${id}`;

const textWire = z.object({
  kind: z.enum(["pdf", "docx", "text"]),
  text: z.string(),
  cut: z.boolean(),
  can_download: z.boolean(),
});

/** `GET /rag/documents/:id/text`, or the one of an attachment of mine: what the AI reads of it. */
export async function getFileText(
  session: SessionData,
  file: Which,
): Promise<Result<FileText, ApiError>> {
  const result = await tenshi().request({
    path: `${pathOf(file)}/text`,
    accessToken: session.at,
    schema: envelope(textWire),
  });
  if (!result.ok) return result;
  const { kind, text, cut, can_download: canDownload } = result.value.data;
  return ok({ kind, text, cut, canDownload });
}

/** `GET /rag/documents/:id/file` (a company asks `rag.download`), or the one of an attachment of mine. */
export async function downloadFile(
  session: SessionData,
  file: Which,
): Promise<Result<AiFile, ApiError>> {
  const result = await tenshi().request({
    path: `${pathOf(file)}/file`,
    accessToken: session.at,
    timeoutMs: DOWNLOAD_TIMEOUT_MS,
    binary: true,
    maxResponseBytes: FILE_MAX_BYTES,
  });
  return result.ok ? ok(result.value as AiFile) : result;
}
