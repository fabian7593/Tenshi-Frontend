import type { Reply } from "./platform";

/**
 * 4c, what the AI may use in the mock backend (backend 3.1.19): `GET` and `PUT /ai/knowledge` per company (the files,
 * the general knowledge and the web; each off, on, or the choice of each person with its default), and what a question
 * of the chat uses (a value against a lock is 403 `knowledge_locked`, nothing left is 400 `nothing_to_use`). `web` of
 * `/__ai` says whether the platform has a search of the web (`on`, `off`) or whether it fails (`fail`: 503
 * `web_failed`). 5b: the app (`app`, with its level `read` or `approve`); `app` of `/__ai` says whether the model may
 * work in it (`on`), the platform turned it off (`off`), or its model did not pass the exam (`not_fit`, how the mock
 * starts, so the other suites see a chat without it). Test-only.
 */

export const KINDS = ["sources", "general", "web", "app"] as const;
export type Kind = (typeof KINDS)[number];
type Mode = "off" | "on" | "choice";
interface Rule {
  mode: Mode;
  default: boolean;
  /** Only of the app: what it may do. */
  level?: "read" | "approve";
}
export type Use = Record<Kind, boolean>;

const DEFAULTS: Record<Kind, Rule> = {
  sources: { mode: "choice", default: true },
  general: { mode: "choice", default: true },
  web: { mode: "choice", default: false },
  app: { mode: "choice", default: true, level: "approve" },
};
/** The credits of one search of the web. */
export const WEB_CREDITS = 1;

const envelope = (status: number, message: string, data: unknown) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info: status === 200 ? "Success" : "INTERNAL-ONLY knowledge rule",
});
const ok = (data: unknown): Reply => ({ status: 200, body: envelope(200, "Success", data) });
const refuse = (status: number, message: string, data: unknown): Reply => ({
  status,
  body: envelope(status, message, data),
});
const isMode = (value: unknown): value is Mode =>
  value === "off" || value === "on" || value === "choice";

export function createAiKnowledgeMock() {
  let web: "on" | "off" | "fail" = "on";
  let app: "on" | "off" | "not_fit" = "not_fit";
  const policies = new Map<string, Record<Kind, Rule>>();

  const reset = () => {
    web = "on";
    app = "not_fit";
    policies.clear();
  };
  const policyOf = (space: string | null) =>
    (space === null ? undefined : policies.get(space)) ?? DEFAULTS;
  const available = (kind: Kind) =>
    kind === "web" ? web !== "off" : kind === "app" ? app === "on" : true;
  const reasonOf = (kind: Kind) =>
    kind === "web" ? "no_provider" : app === "off" ? "app_off" : "model_not_fit";
  /** A kind the company may decide on: one the platform has, or the app while its model is not fit. */
  const decidable = (kind: Kind) => available(kind) || (kind === "app" && app === "not_fit");
  const valueOf = (rule: Rule) => rule.mode === "on" || (rule.mode === "choice" && rule.default);

  const view = (space: string | null, canEdit: boolean) => {
    const policy = policyOf(space);
    const rules = Object.fromEntries(
      KINDS.map((kind) => {
        const rule = policy[kind];
        const there = available(kind);
        return [
          kind,
          {
            mode: rule.mode,
            default: rule.mode === "choice" ? rule.default : rule.mode === "on",
            available: there,
            unavailable_reason: there ? null : reasonOf(kind),
            locked: !there || rule.mode !== "choice",
            value: there && valueOf(rule),
            ...(kind === "app"
              ? { level: rule.level ?? "approve", tiers: { standard: app === "on" } }
              : {}),
          },
        ];
      }),
    );
    return {
      ...rules,
      scope: space === null ? "platform" : "company",
      custom: space !== null && policies.has(space),
      can_edit: space !== null && canEdit,
      web_credits: WEB_CREDITS,
      web_source: "web",
      updated_by: null,
      updated_date: null,
    };
  };

  /** `/ai/knowledge` of the company entered ([space]; null without companies). */
  const route = (
    method: string,
    body: Record<string, unknown>,
    space: string | null,
    canEdit: boolean,
  ): Reply | null => {
    if (method === "GET") return ok(view(space, canEdit));
    if (method !== "PUT") return null;
    if (space === null) return refuse(409, "Conflict", null);
    if (!canEdit) return refuse(403, "Forbidden", null);
    const next = {} as Record<Kind, Rule>;
    for (const kind of KINDS) {
      const raw = body[kind] as Record<string, unknown> | undefined;
      if (raw === undefined || !isMode(raw.mode))
        return refuse(400, "Bad Request", { field: `${kind}.mode` });
      if (!decidable(kind) && raw.mode !== "off")
        return refuse(400, "Bad Request", { reason: "knowledge_unavailable", kind });
      next[kind] = {
        mode: raw.mode,
        default: raw.mode === "choice" ? raw.default === true : raw.mode === "on",
        ...(kind === "app" ? { level: raw.level === "read" ? "read" : "approve" } : {}),
      };
    }
    if (KINDS.every((kind) => next[kind].mode === "off"))
      return refuse(400, "Bad Request", { reason: "nothing_to_use" });
    policies.set(space, next);
    return ok({ ...view(space, canEdit), changed: true });
  };

  /** What a question uses, or why it is refused (a lock, nothing left, the web that fails). */
  const resolve = (
    space: string | null,
    body: Record<string, unknown>,
  ): { use: Use } | { refused: Reply } => {
    const policy = policyOf(space);
    const use = {} as Use;
    for (const kind of KINDS) {
      const rule = policy[kind];
      const asked = typeof body[kind] === "boolean" ? body[kind] : null;
      const value =
        available(kind) && (rule.mode === "choice" && asked !== null ? asked : valueOf(rule));
      if (asked !== null && asked !== value)
        return { refused: refuse(403, "Forbidden", { reason: "knowledge_locked", kind }) };
      use[kind] = value;
    }
    if (!KINDS.some((kind) => use[kind]))
      return { refused: refuse(400, "Bad Request", { reason: "nothing_to_use" }) };
    if (use.web && web === "fail")
      return { refused: refuse(503, "Service Unavailable", { reason: "web_failed" }) };
    return { use };
  };

  /** 3.1.27: what a run may look in, of the [kinds] its agent takes; null for an agent that takes none. */
  const resolveRun = (
    space: string | null,
    body: Record<string, unknown>,
    kinds: readonly Kind[],
  ): { use: Kind[] | null } | { refused: Reply } => {
    if (kinds.length === 0) return { use: null };
    const policy = policyOf(space);
    const use: Kind[] = [];
    for (const kind of kinds) {
      const rule = policy[kind];
      const asked = typeof body[kind] === "boolean" ? body[kind] : null;
      const value =
        available(kind) && (rule.mode === "choice" && asked !== null ? asked : valueOf(rule));
      if (asked !== null && asked !== value)
        return { refused: refuse(403, "Forbidden", { reason: "knowledge_locked", kind }) };
      if (value) use.push(kind);
    }
    return { use };
  };

  const control = (body: Record<string, unknown>) => {
    if (body.web === "on" || body.web === "off" || body.web === "fail") web = body.web;
    if (body.app === "on" || body.app === "off" || body.app === "not_fit") app = body.app;
    return { web, app };
  };
  /** The company lets the AI change things with approval, or only read. */
  const mayChange = (space: string | null) => policyOf(space).app.level !== "read";

  /** 5c: a task that uses the app may be used here now. */
  const usesApp = (space: string | null) => available("app") && policyOf(space).app.mode !== "off";

  return { reset, route, resolve, resolveRun, mayChange, usesApp, control };
}
