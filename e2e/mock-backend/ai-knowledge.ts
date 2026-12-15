import type { Reply } from "./platform";

/**
 * 4c, what the AI may use in the mock backend (backend 3.1.19): `GET` and `PUT /ai/knowledge` per company (the files,
 * the general knowledge and the web; each off, on, or the choice of each person with its default), and what a question
 * of the chat uses (a value against a lock is 403 `knowledge_locked`, nothing left is 400 `nothing_to_use`). `web` of
 * `/__ai` says whether the platform has a search of the web (`on`, `off`) or whether it fails (`fail`: 503
 * `web_failed`). Test-only.
 */

export const KINDS = ["sources", "general", "web"] as const;
export type Kind = (typeof KINDS)[number];
type Mode = "off" | "on" | "choice";
interface Rule {
  mode: Mode;
  default: boolean;
}
export type Use = Record<Kind, boolean>;

const DEFAULTS: Record<Kind, Rule> = {
  sources: { mode: "choice", default: true },
  general: { mode: "choice", default: true },
  web: { mode: "choice", default: false },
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
  const policies = new Map<string, Record<Kind, Rule>>();

  const reset = () => {
    web = "on";
    policies.clear();
  };
  const policyOf = (space: string | null) =>
    (space === null ? undefined : policies.get(space)) ?? DEFAULTS;
  const available = (kind: Kind) => kind !== "web" || web !== "off";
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
            unavailable_reason: there ? null : "no_provider",
            locked: !there || rule.mode !== "choice",
            value: there && valueOf(rule),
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
      if (!available(kind) && raw.mode !== "off")
        return refuse(400, "Bad Request", { reason: "knowledge_unavailable", kind });
      next[kind] = {
        mode: raw.mode,
        default: raw.mode === "choice" ? raw.default === true : raw.mode === "on",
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
      const asked = typeof body[kind] === "boolean" ? (body[kind]) : null;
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

  const control = (body: Record<string, unknown>) => {
    if (body.web === "on" || body.web === "off" || body.web === "fail") web = body.web;
    return { web };
  };

  return { reset, route, resolve, control };
}
