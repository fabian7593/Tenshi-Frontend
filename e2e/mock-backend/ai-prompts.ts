import type { Call, Reply } from "./platform";

/**
 * Step 8, the prompts of the AI (module `prompts`), how their versions do and the index of the search (module
 * `embeddings`) in the mock backend, with the shapes and the refusals of the real one. Only for the super admin. `/__prompts`
 * turns them on (off by default, so the other suites see the app without them), lets "another person" change which version
 * answers and says how the search is. Test-only.
 */

const reply = (status: number, data: unknown, pagination?: unknown): Reply => ({
  status,
  body: {
    status: { id: status === 200 ? 1 : status, message: "Success", http_code: status },
    data,
    info: status === 200 ? "Success" : "INTERNAL-ONLY ai prompts",
    ...(pagination === undefined ? {} : { pagination }),
  },
});

const SUPER_ADMIN = "sam.super@example.com";
const SAM = "Sam Super";
const PERMISSIONS = [
  "ai_prompt.get_all",
  "ai_prompt.get_by_id",
  "ai_prompt.create",
  "ai_prompt.update",
  "prompts.publish",
  "embeddings.read",
  "embeddings.reindex",
];
const KEY = /^[a-z][a-z0-9_]*(\.[a-z0-9_-]+){0,5}$/;
const BLANK = /\{\{\{\s*(\w+)\s*\}\}\}|\{\{\s*(\w+)\s*\}\}/g;

interface Version {
  version: number;
  status: "draft" | "published" | "archived";
  source: "admin" | "seed";
  template: string;
  model: string | null;
  temperature: number | null;
  output_schema: unknown;
  notes: string | null;
  created_date: string;
  updated_date: string | null;
  published_date: string | null;
  created_by_name: string | null;
  published_by_name: string | null;
}
interface Prompt {
  id: number;
  key: string;
  description: string | null;
  active: number | null;
  previous: number | null;
  test: { version: number; percent: number; flag: string | null } | null;
  changed: string;
  versions: Version[];
}

const PAST = "2026-01-10T10:00:00.000Z";
const version = (number: number, template: string, over: Partial<Version> = {}): Version => ({
  version: number,
  status: "published",
  source: "admin",
  template,
  model: null,
  temperature: null,
  output_schema: null,
  notes: null,
  created_date: PAST,
  updated_date: null,
  published_date: PAST,
  created_by_name: "Marco Solís",
  published_by_name: "Sofía Núñez",
  ...over,
});

/** What came with the app was written by nobody. */
const NOBODY = { created_by_name: null, published_by_name: null };
const FIVE_LINES =
  "You are the assistant of the app.\nAnswer in five lines.\nQuestion: {{question}}";
const seeds = (): Prompt[] => [
  {
    id: 1,
    key: "ai.chat",
    description: "The system prompt of the sample chat (POST /ai/chat)",
    active: 4,
    previous: 3,
    test: { version: 5, percent: 20, flag: null },
    changed: new Date().toISOString(),
    versions: [
      version(5, FIVE_LINES.replace("five", "two"), { notes: "Shorter answers" }),
      version(4, FIVE_LINES, { notes: "It says how long the answer is" }),
      version(3, "You are the assistant of the app.\nQuestion: {{question}}", {
        source: "seed",
        ...NOBODY,
        notes: "Before 2.0 it was of the configuration",
      }),
    ],
  },
  {
    id: 2,
    key: "ai.report.query",
    description: "Turns a question in words into a query of the reports",
    active: 1,
    previous: null,
    test: null,
    changed: PAST,
    versions: [
      version(1, "Turn the question into a report.", { source: "seed", ...NOBODY, temperature: 0 }),
    ],
  },
  {
    id: 3,
    key: "support.reply",
    description: "Answers the messages of support",
    active: 1,
    previous: null,
    test: null,
    changed: PAST,
    versions: [
      version(2, "Answer {{customer}} kindly in {{tone}}.", {
        status: "draft",
        published_date: null,
        published_by_name: null,
      }),
      version(1, "Answer {{customer}} kindly."),
    ],
  },
];

const rowOf = (prompt: Prompt) => ({
  id: prompt.id,
  key: prompt.key,
  description: prompt.description,
  active_version: prompt.active,
  previous_version: prompt.previous,
  experiment: prompt.test,
  created_date: PAST,
  updated_date: prompt.changed,
});
const versionOf = (item: Version) => ({
  id: item.version,
  ...item,
  variables: [...item.template.matchAll(BLANK)].map((match) => ({
    name: match[1] ?? match[2],
    raw: match[1] !== undefined,
  })),
  content_hash: `hash-${String(item.version)}`,
  created_by: null,
  published_by: null,
});
const detailOf = (prompt: Prompt) => ({
  ...rowOf(prompt),
  versions: [...prompt.versions].sort((a, b) => b.version - a.version).map(versionOf),
});

/** What each version spent, how long it takes and how many votes it has, by "<prompt>@<version>". */
const USED = [
  { key: "ai.chat@4", calls: 845, errors: 5, credits: 2604, average_ms: 1940 },
  { key: "ai.chat@5", calls: 210, errors: 0, credits: 504, average_ms: 1410 },
  { key: "ai.report.query@1", calls: 12, errors: 0, credits: 60, average_ms: 0 },
];
const VOTES = [
  { key: "ai.chat@4", total: 140, useful: 115, not_useful: 25, useful_percent: 82.1 },
  { key: "ai.chat@5", total: 12, useful: 11, not_useful: 1, useful_percent: 91.7 },
];

const PIECES = 12_340;
const STEP = 4_070;

export function createAiPromptsMock() {
  let on = false;
  let prompts = seeds();
  let search = { status: "active", total: PIECES, done: PIECES, provider: "local" };

  /** Makes [number] the one that answers, as the backend does: a test ends and the old one can come back. */
  const activate = (prompt: Prompt, number: number) => {
    prompt.previous = prompt.active === number ? prompt.previous : prompt.active;
    prompt.active = number;
    prompt.test = null;
    prompt.changed = new Date().toISOString();
  };

  const searchState = () => {
    const { status, total, done, provider } = search;
    const running = status === "indexing";
    const row = {
      id: 1,
      model: "local:Qdrant/paraphrase-multilingual-MiniLM-L12-v2-onnx-Q",
      provider,
      dimensions: 384,
      status,
      total,
      done,
      percent: Math.floor((done * 100) / total),
      error_message: status === "failed" ? "INTERNAL-ONLY out of memory" : null,
      started_date: new Date(Date.now() - 10 * 60_000).toISOString(),
      finished_date: running ? null : new Date().toISOString(),
    };
    return {
      provider,
      model: row.model,
      sends_text_outside: provider === "ai",
      warning: null,
      reindex: row,
      percent: row.percent,
      vectors: done,
      models: [row],
    };
  };

  function routeSearch({ method, path }: Call): Reply | null {
    if (method === "GET" && path === "/embeddings/status") {
      const now = searchState();
      // Each question finds it further on, until it ends
      if (search.status === "indexing") {
        const done = Math.min(PIECES, search.done + STEP);
        search = { ...search, done, status: done === PIECES ? "active" : "indexing" };
      }
      return reply(200, now);
    }
    if (method === "POST" && path === "/embeddings/reindex") {
      if (search.status === "indexing") return reply(409, null);
      search = { ...search, status: "indexing", done: PIECES - 2 * STEP };
      return reply(200, searchState().reindex);
    }
    return null;
  }

  function routeResults({ method, path, query }: Call): Reply | null {
    if (method !== "GET" || query.get("group_by") !== "prompt") return null;
    const frame = {
      scope: "platform",
      group_by: "prompt",
      from: query.get("from"),
      to: query.get("to"),
    };
    if (path === "/ai/usage/summary")
      return reply(200, {
        ...frame,
        totals: {},
        rows: USED.map((row) => ({ ...row, label: row.key, total_tokens: 0, cost_usd: 0 })),
      });
    if (path === "/ai/feedback/summary")
      return reply(200, { ...frame, prompt_key: query.get("prompt_key"), totals: {}, rows: VOTES });
    return null;
  }

  function routeVersion(prompt: Prompt, call: Call, number: number, action: string): Reply | null {
    const found = prompt.versions.find((item) => item.version === number);
    if (found === undefined) return reply(404, null);
    if (found.status !== "draft") return reply(409, null);
    if (call.method === "PUT" && action === "") {
      Object.assign(found, call.body, { updated_date: new Date().toISOString() });
      return reply(200, versionOf(found));
    }
    if (call.method !== "POST" || action !== "publish") return null;
    found.status = "published";
    found.published_date = new Date().toISOString();
    found.published_by_name = SAM;
    if (call.body.activate !== false) activate(prompt, number);
    return reply(200, detailOf(prompt));
  }

  function routePrompt(prompt: Prompt, call: Call, action: string): Reply | null {
    const { method, body } = call;
    const published = prompt.versions.find(
      (item) => item.version === Number(body.version) && item.status === "published",
    );
    switch (`${method} ${action}`) {
      case "GET ":
        return reply(200, detailOf(prompt));
      case "PUT ":
        prompt.description = String(body.description);
        return reply(200, detailOf(prompt));
      case "POST versions": {
        const number = Math.max(0, ...prompt.versions.map((item) => item.version)) + 1;
        const made = version(number, String(body.template), {
          ...(body as Partial<Version>),
          status: "draft",
          published_date: null,
          created_by_name: SAM,
          published_by_name: null,
          created_date: new Date().toISOString(),
        });
        prompt.versions.push(made);
        return reply(200, versionOf(made));
      }
      case "POST activate":
        if (published === undefined) return reply(409, null);
        activate(prompt, published.version);
        return reply(200, detailOf(prompt));
      case "POST rollback":
        if (prompt.previous === null) return reply(409, null);
        activate(prompt, prompt.previous);
        prompt.previous = null;
        return reply(200, detailOf(prompt));
      case "PUT experiment":
        if (published === undefined || published.version === prompt.active) return reply(409, null);
        prompt.test = { version: published.version, percent: Number(body.percent), flag: null };
        return reply(200, detailOf(prompt));
      case "DELETE experiment":
        if (prompt.test === null) return reply(409, null);
        prompt.test = null;
        return reply(200, detailOf(prompt));
      case "POST render": {
        const asked = prompt.versions.find((item) => item.version === Number(body.version));
        if (asked === undefined) return reply(404, null);
        const values = body.variables as Record<string, string>;
        const text = asked.template.replaceAll(BLANK, (_, raw: string, name: string) =>
          String(values[raw] ?? values[name]),
        );
        return reply(200, { key: prompt.key, version: asked.version, variant: "pinned", text });
      }
      default:
        return null;
    }
  }

  return {
    reset() {
      on = false;
      prompts = seeds();
      search = { status: "active", total: PIECES, done: PIECES, provider: "local" };
    },
    /** `on`; `activate` ({ key, version }): another person changes which one answers; `search`: how the index is. */
    control(body: Record<string, unknown>) {
      if (typeof body.on === "boolean") on = body.on;
      const changed = body.activate as { key: string; version: number } | undefined;
      const prompt = prompts.find((item) => item.key === changed?.key);
      if (changed !== undefined && prompt !== undefined) activate(prompt, changed.version);
      if (body.search !== undefined) search = { ...search, ...(body.search as object) };
      return { prompts: prompts.map(detailOf), search };
    },
    /** The modules and the permissions it adds to a person. */
    modules: () => (on ? ["prompts", "embeddings"] : []),
    given: (email: string) => (on && email === SUPER_ADMIN ? PERMISSIONS : []),

    route(call: Call, email: string): Reply | null {
      const { method, path, query, body } = call;
      const mine = /^\/(prompts|embeddings)(\/|$)/.test(path);
      if (!on) return null;
      if (email !== SUPER_ADMIN) return mine ? reply(403, null) : null;
      if (!mine) return routeResults(call);
      if (path.startsWith("/embeddings")) return routeSearch(call);
      if (path === "/prompts" && method === "GET") {
        const size = Number(query.get("size") ?? 20);
        const page = Number(query.get("page") ?? 1);
        const rows = [...prompts].sort((a, b) => a.key.localeCompare(b.key));
        return reply(200, rows.slice((page - 1) * size, page * size).map(rowOf), {
          page,
          size,
          total: rows.length,
          total_pages: Math.ceil(rows.length / size),
        });
      }
      if (path === "/prompts" && method === "POST") {
        const key = String(body.key);
        if (!KEY.test(key)) return reply(400, null);
        if (prompts.some((item) => item.key === key)) return reply(409, null);
        const made: Prompt = {
          id: prompts.length + 1,
          key,
          description: String(body.description ?? ""),
          active: null,
          previous: null,
          test: null,
          changed: new Date().toISOString(),
          versions: [],
        };
        prompts.push(made);
        return reply(200, detailOf(made));
      }
      const [, , key = "", action = "", number = "", verb = ""] = path.split("/");
      const prompt = prompts.find((item) => item.key === decodeURIComponent(key));
      if (prompt === undefined) return reply(404, null);
      return number === ""
        ? routePrompt(prompt, call, action)
        : routeVersion(prompt, call, Number(number), verb);
    },
  };
}
