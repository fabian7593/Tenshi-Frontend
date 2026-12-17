import type { Call, Reply } from "./platform";

/**
 * The sources of the AI in the mock backend (phase 3, step 4), answered as the real one does: the instructions of the
 * company and of each person (`GET`/`PUT /ai/instructions`), the files of the company (`/rag/documents`, `/rag/limits`),
 * and the extraction of the text of a PDF uploaded with tus (`/extractions`, by the id tus gave the upload). A new file is
 * "indexing" the first time it is listed and "ready" after. Test-only.
 */

const envelope = (status: number, message: string, data: unknown) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info: status === 200 ? "Success" : "INTERNAL-ONLY sources rule",
});
const ok = (data: unknown): Reply => ({ status: 200, body: envelope(200, "Success", data) });
/** The file of a source or of an attachment, as the backend sends it. */
export const fileReply = (name: string, text: string): Reply => ({
  status: 200,
  body: null,
  raw: {
    type: "text/plain; charset=utf-8",
    bytes: Buffer.from(text),
    disposition: `attachment; filename="${name}"`,
  },
});

const refuse = (status: number): Reply => ({
  status,
  body: envelope(
    status,
    status === 403 ? "Forbidden" : status === 404 ? "Not Found" : "Bad Request",
    null,
  ),
});
const listed = (rows: unknown[]): Reply => ({
  status: 200,
  body: {
    ...envelope(200, "Success", rows),
    pagination: { total: rows.length, page: 1, size: 100, total_pages: 1 },
  },
});

const SPACE_MAX = 4000;
const PERSON_MAX = 1500;
/** About one token every four characters, plus the tags of its block. */
const tokensOf = (text: string) => (text === "" ? 0 : Math.ceil(text.length / 4) + 12);

interface Source {
  id: number;
  source: string;
  status: "indexing" | "indexed";
  chars: number;
  by: string;
  shared: boolean;
  updated: string;
}

/** Who asks: the company entered, the person, and whether they may change what the company's AI follows and reads. */
export interface SourcesWho {
  organizationId: string | null;
  email: string;
  name: string;
  can: (permission: string) => boolean;
}

/**
 * [finishedUpload] reads the shared tus server of the mock (the one of the logo): a finished upload of a person by the
 * id tus gave it.
 */
export function createAiSourcesMock(
  finishedUpload: (id: string, owner: string) => { name: string } | null,
) {
  const spaces = new Map<string, string>();
  const people = new Map<string, string>();
  const files = new Map<string, Source[]>();
  const extractions = new Map<number, { name: string; chars: number }>();
  let nextId = 1;

  const reset = () => {
    spaces.clear();
    people.clear();
    files.clear();
    extractions.clear();
    nextId = 1;
  };

  const spaceOf = (who: SourcesWho) => who.organizationId ?? `user:${who.email}`;

  const view = (who: SourcesWho) => {
    const space = who.organizationId === null ? null : (spaces.get(who.organizationId) ?? "");
    const mine = people.get(who.email) ?? "";
    return {
      space:
        space === null
          ? null
          : {
              text: space,
              updated_by: null,
              updated_date: null,
              can_edit: who.can("ai.instructions"),
              shared_with_clients: null,
              max_chars: SPACE_MAX,
              tokens: tokensOf(space),
            },
      agency: null,
      mine: { text: mine, updated_date: null, max_chars: PERSON_MAX, tokens: tokensOf(mine) },
      tokens_per_message: tokensOf(space ?? "") + tokensOf(mine),
    };
  };

  const writeInstructions = (who: SourcesWho, body: Record<string, unknown>): Reply => {
    const text = typeof body.text === "string" ? body.text.trim() : null;
    if (text === null || (body.scope !== "space" && body.scope !== "person")) return refuse(400);
    if (body.scope === "space") {
      if (who.organizationId === null) return refuse(409);
      if (!who.can("ai.instructions")) return refuse(403);
      if (text.length > SPACE_MAX) return refuse(400);
      spaces.set(who.organizationId, text);
    } else {
      if (text.length > PERSON_MAX) return refuse(400);
      people.set(who.email, text);
    }
    return ok(view(who));
  };

  const rowOf = (item: Source) => ({
    id: item.id,
    collection: "default",
    source: item.source,
    title: item.source,
    status: item.status,
    revision: 1,
    uploaded_by: "u-1",
    uploaded_by_name: item.by,
    shared_with_clients: item.shared,
    from_agency: false,
    char_count: item.chars,
    chunk_count: 1,
    error_message: null,
    extraction_id: null,
    created_date: item.updated,
    updated_date: item.updated,
  });

  const add = (who: SourcesWho, name: string, chars: number): Reply => {
    const list = files.get(spaceOf(who)) ?? [];
    const item: Source = {
      id: nextId++,
      source: name,
      status: "indexing",
      chars,
      by: who.name,
      shared: false,
      updated: new Date().toISOString(),
    };
    files.set(spaceOf(who), [item, ...list.filter((entry) => entry.source !== name)]);
    return ok(rowOf(item));
  };

  const route = (call: Call, who: SourcesWho): Reply | null => {
    const { method, path, body } = call;
    if (path === "/ai/instructions") {
      if (method === "GET") return ok(view(who));
      if (method === "PUT") return writeInstructions(who, body);
    }
    const manage = who.organizationId === null || who.can("rag.manage");
    const list = files.get(spaceOf(who)) ?? [];
    if (method === "GET" && path === "/rag/documents") {
      const rows = list.map(rowOf);
      // Read once while indexing, ready the next time
      for (const item of list) item.status = "indexed";
      return listed(rows);
    }
    if (method === "GET" && path === "/rag/shared") return listed([]);
    if (method === "GET" && path === "/rag/limits")
      return ok({
        plan: "free",
        documents: { used: list.length, limit: 5 },
        storage_mb: { used: 0.4, limit: 50 },
        max_file_mb: 10,
        max_document_chars: 200_000,
        index_credits: 0,
      });
    if (method === "POST" && path === "/rag/documents") {
      if (!who.can("rag.create") || !manage) return refuse(403);
      if (typeof body.extraction_id === "number") {
        const extraction = extractions.get(body.extraction_id);
        return extraction === undefined ? refuse(404) : add(who, extraction.name, extraction.chars);
      }
      if (typeof body.source !== "string" || typeof body.text !== "string") return refuse(400);
      return add(who, body.source, body.text.length);
    }
    // 3.1.27: the text of a source for every reader; its file with rag.download
    const opened = /^\/rag\/documents\/(\d+)\/(text|file)$/.exec(path);
    if (method === "GET" && opened !== null) {
      const item = list.find((entry) => entry.id === Number(opened[1]));
      if (item === undefined) return refuse(404);
      const mayTake = who.organizationId === null || who.can("rag.download");
      const text = `The text of ${item.source}: 7 days to return, with the receipt.`;
      if (opened[2] === "text")
        return ok({
          id: item.id,
          source: item.source,
          title: null,
          kind: item.source.endsWith(".pdf") ? "pdf" : "text",
          text,
          cut: false,
          char_count: item.chars,
          can_download: mayTake,
        });
      return mayTake ? fileReply(item.source, text) : refuse(403);
    }
    const one = /^\/rag\/documents\/(\d+)$/.exec(path);
    if (one !== null) {
      const item = list.find((entry) => entry.id === Number(one[1]));
      if (item === undefined) return refuse(404);
      if (!manage) return refuse(403);
      if (method === "DELETE") {
        files.set(
          spaceOf(who),
          list.filter((entry) => entry !== item),
        );
        return ok(rowOf(item));
      }
      if (method === "PATCH") {
        item.shared = body.shared_with_clients === true;
        return ok(rowOf(item));
      }
    }
    if (method === "POST" && path === "/extractions") {
      const upload = finishedUpload(String(body.upload_id), who.email);
      if (upload === null) return refuse(404);
      const id = nextId++;
      // A file called "scan" has no text in it, like a photo
      extractions.set(id, { name: upload.name, chars: /scan/i.test(upload.name) ? 0 : 6200 });
      return ok({
        id,
        name: upload.name,
        kind: "pdf",
        status: "queued",
        pages: null,
        characters: null,
      });
    }
    const reading = /^\/extractions\/(\d+)$/.exec(path);
    if (method === "GET" && reading !== null) {
      const extraction = extractions.get(Number(reading[1]));
      if (extraction === undefined) return refuse(404);
      return ok({
        id: Number(reading[1]),
        name: extraction.name,
        kind: "pdf",
        status: "completed",
        pages: 2,
        characters: extraction.chars,
        truncated: false,
      });
    }
    return null;
  };

  return { reset, route };
}
