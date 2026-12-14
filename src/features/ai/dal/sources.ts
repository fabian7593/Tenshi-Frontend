import "server-only";
import { z } from "zod";
import { envelope, listEnvelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import type {
  ExtractionView,
  InstructionsScope,
  InstructionsView,
  SourceLimits,
  SourceRow,
} from "../sources-rules";

/**
 * What the page "Sources" reads and changes in the backend: the instructions of the chat (`/ai/instructions`, backend
 * 3.1.17), the sources of the space (`/rag/*`) and, for a PDF or a Word file, its upload (`/uploads/files`, the
 * resumable protocol) and the extraction of its text (`/extractions`). The backend decides who may do each thing.
 */

/** The collection the chat reads (the backend's `CHAT_COLLECTION`). */
const COLLECTION = "default";

const instructionsWire = z.object({
  space: z
    .object({
      text: z.string(),
      updated_by: z.object({ id: z.string(), name: z.string() }).nullable(),
      updated_date: z.string().nullable(),
      can_edit: z.boolean(),
      shared_with_clients: z.boolean().nullable(),
      max_chars: z.number().int(),
      tokens: z.number(),
    })
    .nullable(),
  agency: z.object({ text: z.string(), tokens: z.number() }).nullable(),
  mine: z.object({
    text: z.string(),
    updated_date: z.string().nullable(),
    max_chars: z.number().int(),
    tokens: z.number(),
  }),
  tokens_per_message: z.number(),
});

function instructionsOf(wire: z.infer<typeof instructionsWire>): InstructionsView {
  return {
    space:
      wire.space === null
        ? null
        : {
            text: wire.space.text,
            updatedBy: wire.space.updated_by?.name ?? null,
            updatedDate: wire.space.updated_date,
            canEdit: wire.space.can_edit,
            sharedWithClients: wire.space.shared_with_clients,
            maxChars: wire.space.max_chars,
            tokens: wire.space.tokens,
          },
    agency: wire.agency,
    mine: {
      text: wire.mine.text,
      updatedDate: wire.mine.updated_date,
      maxChars: wire.mine.max_chars,
      tokens: wire.mine.tokens,
    },
    tokensPerMessage: wire.tokens_per_message,
  };
}

/** `GET /ai/instructions`. */
export async function getInstructions(
  session: SessionData,
): Promise<Result<InstructionsView, ApiError>> {
  const result = await tenshi().request({
    path: "/ai/instructions",
    accessToken: session.at,
    schema: envelope(instructionsWire),
  });
  return result.ok ? ok(instructionsOf(result.value.data)) : result;
}

/** `PUT /ai/instructions`: an empty text removes them; `shared` only for an agency (undefined: as it was). */
export async function putInstructions(
  session: SessionData,
  change: { scope: InstructionsScope; text: string; shared?: boolean },
): Promise<Result<InstructionsView, ApiError>> {
  const result = await tenshi().request({
    method: "PUT",
    path: "/ai/instructions",
    accessToken: session.at,
    body: {
      scope: change.scope,
      text: change.text,
      ...(change.shared === undefined ? {} : { shared_with_clients: change.shared }),
    },
    schema: envelope(instructionsWire),
  });
  return result.ok ? ok(instructionsOf(result.value.data)) : result;
}

const sourceWire = z.object({
  id: z.number().int(),
  source: z.string(),
  status: z.enum(["queued", "indexing", "indexed", "failed"]),
  char_count: z.number().nullish(),
  error_message: z.string().nullish(),
  uploaded_by_name: z.string().nullish(),
  from_agency: z.boolean().optional(),
  shared_with_clients: z.boolean().optional(),
  updated_date: z.string(),
});

function sourceOf(wire: z.infer<typeof sourceWire>): SourceRow {
  return {
    id: wire.id,
    name: wire.source,
    status: wire.status,
    chars: wire.char_count ?? 0,
    error: wire.error_message ?? null,
    uploadedBy: wire.uploaded_by_name ?? null,
    fromAgency: wire.from_agency === true,
    shared: wire.shared_with_clients === true,
    updated: wire.updated_date,
  };
}

/** `GET /rag/documents`: the sources of my space, the newest first (`/rag/shared`: what the agency shares). */
export async function listSources(
  session: SessionData,
  from: "space" | "agency" = "space",
): Promise<Result<SourceRow[], ApiError>> {
  const result = await tenshi().request({
    path: from === "space" ? "/rag/documents" : "/rag/shared",
    query: { collection: COLLECTION, page: 1, size: 100 },
    accessToken: session.at,
    schema: listEnvelope(sourceWire),
  });
  return result.ok ? ok(result.value.data.map(sourceOf)) : result;
}

const limitsWire = z.object({
  documents: z.object({ used: z.number(), limit: z.number().nullable() }),
  storage_mb: z.object({ used: z.number(), limit: z.number().nullable() }),
  max_file_mb: z.number().nullable(),
  max_document_chars: z.number(),
  index_credits: z.number().nullable(),
});

/** `GET /rag/limits?chars=`: the sources against the plan, and what indexing [chars] characters costs. */
export async function getSourceLimits(
  session: SessionData,
  chars: number | null = null,
): Promise<Result<SourceLimits, ApiError>> {
  const result = await tenshi().request({
    path: "/rag/limits",
    query: chars === null ? {} : { chars },
    accessToken: session.at,
    schema: envelope(limitsWire),
  });
  if (!result.ok) return result;
  const wire = result.value.data;
  return ok({
    documents: wire.documents,
    storageMb: wire.storage_mb,
    maxFileMb: wire.max_file_mb,
    maxDocumentChars: wire.max_document_chars,
    indexCredits: wire.index_credits,
  });
}

/** `DELETE /rag/documents/{id}`: a source for good (its text, pieces and vectors). */
export async function removeSource(
  session: SessionData,
  id: number,
): Promise<Result<null, ApiError>> {
  const result = await tenshi().request({
    method: "DELETE",
    path: `/rag/documents/${id}`,
    accessToken: session.at,
  });
  return result.ok ? ok(null) : result;
}

/** `PATCH /rag/documents/{id}`: an agency shares a source with its client workspaces, read only (or stops). */
export async function shareSource(
  session: SessionData,
  id: number,
  shared: boolean,
): Promise<Result<null, ApiError>> {
  const result = await tenshi().request({
    method: "PATCH",
    path: `/rag/documents/${id}`,
    accessToken: session.at,
    body: { shared_with_clients: shared },
  });
  return result.ok ? ok(null) : result;
}

/** `POST /rag/documents`: a text file as it is, or a finished extraction of a PDF or a Word file. */
export async function addSource(
  session: SessionData,
  file: { name: string; text: string } | { extractionId: number },
): Promise<Result<SourceRow, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/rag/documents",
    accessToken: session.at,
    body:
      "extractionId" in file
        ? { extraction_id: file.extractionId, collection: COLLECTION }
        : { source: file.name, text: file.text, collection: COLLECTION },
    schema: envelope(sourceWire),
  });
  return result.ok ? ok(sourceOf(result.value.data)) : result;
}

const TUS = { "tus-resumable": "1.0.0" } as const;
const tusDone = z.object({ location: z.string().nullable() });
const UPLOAD_ID = /^[A-Za-z0-9_-]{8,64}$/;

/**
 * Sends a PDF or a Word file with the resumable protocol (`POST /uploads/files` makes the upload, `PATCH` sends the
 * bytes in one part) and answers the id of the upload. The plan decides the largest file (413).
 */
export async function sendSourceFile(
  session: SessionData,
  file: { name: string; type: string; bytes: Uint8Array },
): Promise<Result<string, ApiError>> {
  const label = (value: string) => Buffer.from(value, "utf8").toString("base64");
  const created = await tenshi().request({
    method: "POST",
    path: "/uploads/files",
    accessToken: session.at,
    headersOnly: true,
    headers: {
      ...TUS,
      "upload-length": String(file.bytes.byteLength),
      "upload-metadata": `filename ${label(file.name)},filetype ${label(file.type || "application/octet-stream")}`,
    },
  });
  if (!created.ok) return created;
  const id = tusDone.safeParse(created.value).data?.location?.split("/").pop() ?? "";
  if (!UPLOAD_ID.test(id)) {
    return {
      ok: false,
      error: {
        kind: "invalid_response",
        requestId: "",
        message: "the upload has no id",
        status: 201,
      },
    };
  }
  const sent = await tenshi().request({
    method: "PATCH",
    path: `/uploads/files/${id}`,
    accessToken: session.at,
    headersOnly: true,
    rawBody: file.bytes,
    timeoutMs: 120_000,
    headers: { ...TUS, "content-type": "application/offset+octet-stream", "upload-offset": "0" },
  });
  return sent.ok ? ok(id) : sent;
}

const extractionWire = z.object({
  id: z.number().int(),
  status: z.enum(["queued", "running", "completed", "failed"]),
  pages: z.number().nullish(),
  characters: z.number().nullish(),
  truncated: z.boolean().optional(),
});

/** The error of a failed extraction stays in the backend: the page says it in words (`extractionProblem`). */
function extractionOf(wire: z.infer<typeof extractionWire>): ExtractionView {
  return {
    id: wire.id,
    status: wire.status,
    pages: wire.pages ?? null,
    chars: wire.characters ?? 0,
    truncated: wire.truncated === true,
    failed: wire.status === "failed",
  };
}

/** `POST /extractions { upload_id }`: the text of a finished upload is read by the queue. */
export async function startExtraction(
  session: SessionData,
  uploadId: string,
): Promise<Result<ExtractionView, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/extractions",
    accessToken: session.at,
    body: { upload_id: uploadId },
    schema: envelope(extractionWire),
  });
  return result.ok ? ok(extractionOf(result.value.data)) : result;
}

/** `GET /extractions/{id}`: how the extraction of a file goes. */
export async function getExtraction(
  session: SessionData,
  id: number,
): Promise<Result<ExtractionView, ApiError>> {
  const result = await tenshi().request({
    path: `/extractions/${id}`,
    accessToken: session.at,
    schema: envelope(extractionWire),
  });
  return result.ok ? ok(extractionOf(result.value.data)) : result;
}
