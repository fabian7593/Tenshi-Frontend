import type { Call, Reply } from "./platform";

/**
 * The search of the AI in the mock backend (`GET /ai/search`, backend 3.1.13), with the shapes and the refusals of the real
 * one. It reads only what the person's own routes give them (their sources, their conversations and the ones shared with
 * them), so a search never shows what they could not open. It finds by words; with `search_mode: "hybrid"` of `/__ai` it
 * also finds a few other words for the same thing, as the meaning does. `search` (`on`, `off`, `not_in_plan`) is the piece
 * of the plan, and `search_busy: true` answers a 429. Test-only.
 */

const answer = (status: number, message: string, data: unknown): Reply => ({
  status,
  body: {
    status: { id: status === 200 ? 1 : status, message, http_code: status },
    data,
    info: status === 200 ? "Success" : "INTERNAL-ONLY ai search",
  },
});

const MAX_CHARS = 300;
const MAX_LIMIT = 20;
/** Other words for the same thing, for the search by meaning. */
const MEANS: Readonly<Record<string, readonly string[]>> = {
  delivery: ["shipping"],
  refund: ["return"],
  envío: ["shipping"],
};

type Piece = "on" | "off" | "not_in_plan";
type Row = Record<string, unknown>;

export interface SearchWho {
  /** `ai.get_all`. */
  canSearch: boolean;
  /** What the person gets from one of their own routes, or `null` when it refuses them. */
  read: (path: string) => unknown;
}

const rowsOf = (data: unknown): Row[] => (Array.isArray(data) ? (data as Row[]) : []);
const textOf = (value: unknown): string => (typeof value === "string" ? value : "");

export function createAiSearchMock() {
  let piece: Piece = "on";
  let mode: "keywords" | "hybrid" = "keywords";
  let busy = false;

  const reset = () => {
    piece = "on";
    mode = "keywords";
    busy = false;
  };

  /** How [text] has something of the question: by a word of it, by its meaning, or not at all (`null`). */
  const matchOf = (text: string, words: readonly string[]): string[] | null => {
    const lower = text.toLowerCase();
    const has = (word: string) => lower.includes(word);
    const found = [
      ...(words.some(has) ? ["keywords"] : []),
      ...(mode === "hybrid" && words.some((word) => has(word) || (MEANS[word] ?? []).some(has))
        ? ["vectors"]
        : []),
    ];
    return found.length === 0 ? null : found;
  };

  const sourcesOf = (who: SearchWho, words: readonly string[]) =>
    rowsOf(who.read("/rag/documents")).flatMap((row) => {
      const text = textOf((who.read(`/rag/documents/${String(row.id)}/text`) as Row | null)?.text);
      const matched = matchOf(`${textOf(row.source)} ${text}`, words);
      return matched === null
        ? []
        : [
            {
              document_id: row.id,
              source: row.source,
              title: row.title,
              excerpt: text,
              from_agency: false,
              matched_by: matched,
            },
          ];
    });

  const conversationsOf = (who: SearchWho, words: readonly string[]) =>
    [
      ...rowsOf(who.read("/ai/conversations")),
      ...rowsOf(who.read("/ai/conversations/shared")),
    ].flatMap((row) => {
      const read = who.read(`/ai/conversations/${String(row.id)}`) as Row | null;
      for (const message of rowsOf(read?.messages)) {
        const matched = matchOf(textOf(message.content), words);
        if (matched !== null)
          return [
            {
              conversation_id: row.id,
              title: row.title,
              message_id: message.id,
              role: message.role,
              excerpt: textOf(message.content),
              owner: row.owner ?? null,
              matched_by: matched,
            },
          ];
      }
      return [];
    });

  const route = ({ method, path, query }: Call, who: SearchWho): Reply | null => {
    if (method !== "GET" || path !== "/ai/search") return null;
    if (piece === "off") return answer(404, "Not Found", null);
    if (!who.canSearch) return answer(403, "Forbidden", null);
    if (piece === "not_in_plan")
      return answer(403, "Forbidden", { reason: "not_in_plan", feature: "search" });
    if (busy) return answer(429, "Too Many Requests", null);
    const q = (query.get("q") ?? "").trim().replace(/\s+/g, " ");
    const limit = Number(query.get("limit") ?? 5);
    const wrong = (field: string, code: string) =>
      answer(400, "Bad Request", { errors: [{ field, code }] });
    if (q === "") return wrong("q", "required");
    if (q.length > MAX_CHARS) return wrong("q", "too_long");
    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) return wrong("limit", "range");
    // As the real one, the short words ("we", "for") say nothing
    const words = q.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? [];
    return answer(200, "Success", {
      query: q,
      mode,
      sources: sourcesOf(who, words).slice(0, limit),
      conversations: conversationsOf(who, words).slice(0, limit),
    });
  };

  const control = (body: Record<string, unknown>) => {
    if (body.search === "on" || body.search === "off" || body.search === "not_in_plan")
      piece = body.search;
    if (body.search_mode === "hybrid" || body.search_mode === "keywords") mode = body.search_mode;
    if (typeof body.search_busy === "boolean") busy = body.search_busy;
    return { search: piece, search_mode: mode, search_busy: busy };
  };

  return { reset, route, control, piece: () => piece, mode: () => mode };
}
