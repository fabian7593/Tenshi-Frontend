/**
 * The rules of the page "Sources" (step 4, P5, P6 and the instructions of d21): what the AI follows and reads in a space.
 * Pure: the screens and their tests share them.
 */

/** The instructions the chat follows here (`GET /ai/instructions`). */
export interface InstructionsView {
  /** Those of the company, the agency or the client workspace; null without companies. */
  space: {
    text: string;
    /** Who wrote them last (a name), or null. */
    updatedBy: string | null;
    updatedDate: string | null;
    canEdit: boolean;
    /** An agency only: whether its client workspaces follow them too (null elsewhere). */
    sharedWithClients: boolean | null;
    maxChars: number;
    tokens: number;
  } | null;
  /** What the agency shares with this client workspace (read only), or null. */
  agency: { text: string; tokens: number } | null;
  /** My own, the same in every company. */
  mine: { text: string; updatedDate: string | null; maxChars: number; tokens: number };
  /** What all of them add to each question (read again every time). */
  tokensPerMessage: number;
}

/** Whose instructions a change writes. */
export type InstructionsScope = "space" | "person";

export type SourceStatus = "queued" | "indexing" | "indexed" | "failed";

/** One source of the space (`GET /rag/documents`), or one the agency shares (`GET /rag/shared`). */
export interface SourceRow {
  id: number;
  /** The name of the file. */
  name: string;
  status: SourceStatus;
  chars: number;
  error: string | null;
  /** Who added its current version (a name), or null. */
  uploadedBy: string | null;
  fromAgency: boolean;
  /** An agency: whether its client workspaces read it. */
  shared: boolean;
  updated: string;
}

/** How much of the plan the sources use, the limits of one file and what indexing a text costs (`GET /rag/limits`). */
export interface SourceLimits {
  documents: { used: number; limit: number | null };
  storageMb: { used: number; limit: number | null };
  maxFileMb: number | null;
  maxDocumentChars: number;
  /** Credits to index the text asked about (0 with the local model), or null when none was asked about. */
  indexCredits: number | null;
}

/** A text extraction of a PDF or a Word file (`GET /extractions/:id`). */
export interface ExtractionView {
  id: number;
  status: "queued" | "running" | "completed" | "failed";
  pages: number | null;
  /** The characters of its text once read (0: a photo or a scan, nothing to read). */
  chars: number;
  /** Whether its text was cut at the limit of an extraction. */
  truncated: boolean;
  failed: boolean;
}

/** The files the page takes. A text file is read as it is; a PDF or Word file goes through the extraction of its text. */
export const SOURCE_ACCEPT = ".pdf,.docx,.txt,.md";
const TEXT_FILE = /\.(txt|md)$/i;
const EXTRACTED_FILE = /\.(pdf|docx)$/i;

/** The largest file the web passes on (the plan of the company may allow less: the backend says). */
export const SOURCE_ROUTE_CEILING = 20 * 1024 * 1024;

/** The longest name of a source the backend keeps. */
export const SOURCE_NAME_MAX = 350;

/** How a file reaches the sources: read as text, through the extraction, or not at all. */
/** How a file is read: as it is (TXT, Markdown) or through the extraction of its text (PDF, Word). */
export type FileKind = "text" | "extracted";

export function fileKindOf(name: string): FileKind | null {
  if (TEXT_FILE.test(name)) return "text";
  if (EXTRACTED_FILE.test(name)) return "extracted";
  return null;
}

/** About how many pages a text is (about 3 000 characters a page), at least 1. */
export function pagesOf(chars: number): number {
  return Math.max(1, Math.round(chars / 3000));
}

/** Whether a source is still being read: the list asks again in a moment. */
export function isPending(row: Pick<SourceRow, "status">): boolean {
  return row.status === "queued" || row.status === "indexing";
}

/** Why a file could not be added, in words: the key of `ai.sources.why` (never the text of the backend). */
export type FailReason =
  "unreadable" | "noText" | "notPrepared" | "type" | "tooLarge" | "empty" | "notWhatItSays";

/** How many bytes of a file are enough to tell a PDF or a Word file by its first bytes. */
export const HEAD_BYTES = 1024;

/**
 * Whether the first bytes of a PDF or Word file are those of one: a renamed program ("programa.pdf") or a text saved
 * as ".docx" is refused at once, in words, instead of failing a minute later in the queue. A PDF may have a little
 * before "%PDF-" (it only has to be in its first kilobyte); a .docx is a zip, so it starts with "PK".
 */
export function looksLikeItsName(name: string, head: Uint8Array): boolean {
  const text = String.fromCharCode(...head.subarray(0, HEAD_BYTES));
  if (/\.pdf$/i.test(name)) return text.includes("%PDF-");
  if (/\.docx$/i.test(name)) return text.startsWith("PK\u0003\u0004");
  return true;
}

/** What went wrong with a finished extraction, or null when its text can be added. */
export function extractionProblem(extraction: ExtractionView): FailReason | null {
  if (extraction.failed) return "unreadable";
  if (extraction.status === "completed" && extraction.chars === 0) return "noText";
  return null;
}

/** Whether one more source fits the plan (a limit of null is no limit). */
export function roomForOneMore(limits: SourceLimits): boolean {
  return limits.documents.limit === null || limits.documents.used < limits.documents.limit;
}

/**
 * Whether the files an agency shares may reach this space, so they are listed (read only) beside its own: a client workspace,
 * also as its own people see it (to them it is a company; the backend answers nothing for a company of no agency). The AI
 * already reads and cites them there: a file it cites is never missing from the page.
 */
export function readsAgencyFiles(owner: "personal" | "company" | "agency" | "client"): boolean {
  return owner === "client" || owner === "company";
}
