import type { Call, Reply } from "./platform";
import { createAiAgentsMock } from "./ai-agents";
import { createAiChatMock } from "./ai-chat";
import { createAiCompleteMock } from "./ai-complete";
import { createAiExamsMock } from "./ai-exams";
import { createAiKnowledgeMock } from "./ai-knowledge";
import { createAiRulesMock } from "./ai-rules";
import { createAiSearchMock } from "./ai-search";
import { createAiSourcesMock } from "./ai-sources";
import { createAiTasksMock, type TaskWho } from "./ai-tasks";
import { createAiUsageMock } from "./ai-usage";
import { USERS, type MockUser } from "./users";

/**
 * The AI of the mock backend (phase 3), answered as the real one does: the monthly caps of a company
 * (`GET`/`PUT /me/credits/caps`) and the levels of AI (`GET /ai/tiers`). The module is off until `/__ai` turns it on, so
 * the other suites see nothing of it. What happens when the credits run out is `auto-pay.ts`. Test-only.
 */

const envelope = (status: number, message: string, data: unknown) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info: status === 200 ? "Success" : "INTERNAL-ONLY ai rule",
});
const ok = (data: unknown): Reply => ({ status: 200, body: envelope(200, "Success", data) });
const refuse = (status: number, reason: string | null, field?: string): Reply => ({
  status,
  body: envelope(
    status,
    status === 403 ? "Forbidden" : status === 409 ? "Conflict" : "Bad Request",
    reason === null ? (field === undefined ? null : { field }) : { reason },
  ),
});

/** The roles of the companies of the mock, as `GET /me/credits/caps` lists them (only the ones below the viewer). */
const ROLES = [
  { code: "manager", name: "Manager", level: 50 },
  { code: "support", name: "Support", level: 30 },
  { code: "member", name: "Member", level: 20 },
];

/** The models of `AI.TIERS` with `AI.CHAT.PICKER` "models": one the plan does not open is not offered. */
const MODELS = [
  {
    id: "fast",
    name: "Fast",
    tier: "standard",
    multiplier: 1,
    available: true,
    reason: null,
    app: true,
  },
  {
    id: "deep",
    name: "Deep thinking",
    tier: "advanced",
    multiplier: 4,
    available: true,
    reason: null,
    app: false,
  },
  {
    id: "max",
    name: "Max",
    tier: "advanced",
    multiplier: 12,
    available: false,
    reason: "not_in_plan",
    app: true,
  },
];

interface Caps {
  wallet: number | null;
  roles: Map<string, number | null>;
  people: Map<string, number>;
}

/** Who asks: the account, the company entered, the level of their role there and what they hold. */
export interface AiWho {
  user: MockUser;
  organizationId: string | null;
  level: number;
  can: (permission: string) => boolean;
  /** The role of a member of the company entered, or `null` when the email is not one. */
  roleOf: (email: string) => string | null;
}

const isCount = (value: unknown, min: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= 2_147_483_647;

/**
 * [finishedUpload]: a finished tus upload of a person, from the shared tus server of the mock (for the sources).
 * [languages]: the active ones, which a proposal of "Complete with AI" writes in.
 */
export function createAiMock(
  finishedUpload: (id: string, owner: string) => { name: string } | null,
  languages: () => string[],
) {
  let on = false;
  const caps = new Map<string, Caps>();
  const knowledge = createAiKnowledgeMock();
  const rules = createAiRulesMock();
  const sources = createAiSourcesMock(finishedUpload);
  // Step 5: the agents; `agents` of `/__ai` says whether the plan has them (`not_in_plan` by default, as before)
  let agentsPiece: "on" | "off" | "not_in_plan" = "not_in_plan";
  let agentsSpace: string | null = null;
  // Step 8: the chat picks a model instead of a level (`picker: "models"` of `/__ai`), and the last one asked to
  let picker: "tiers" | "models" = "tiers";
  let asked: unknown = null;
  const agents = createAiAgentsMock((text, person) => rules.stopOf(agentsSpace, text, person));
  const chat = createAiChatMock(agents);
  const exams = createAiExamsMock();
  const tasks = createAiTasksMock();
  const usage = createAiUsageMock();
  const search = createAiSearchMock();
  const complete = createAiCompleteMock(languages);

  const reset = () => {
    on = false;
    caps.clear();
    chat.reset();
    knowledge.reset();
    rules.reset();
    sources.reset();
    agents.reset();
    exams.reset();
    tasks.reset();
    search.reset();
    complete.reset();
    agentsPiece = "not_in_plan";
    picker = "tiers";
    asked = null;
  };

  const capsOf = (key: string): Caps => {
    let found = caps.get(key);
    if (found === undefined) {
      found = { wallet: null, roles: new Map(), people: new Map() };
      caps.set(key, found);
    }
    return found;
  };

  const month = () => {
    const now = new Date();
    const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    return {
      month: `${String(now.getUTCFullYear())}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`,
      resets_at: next.toISOString(),
    };
  };

  const capsView = (who: AiWho) => {
    const key = who.organizationId ?? `user:${who.user.email}`;
    const state = capsOf(key);
    const manager = who.organizationId !== null && who.can("organization.billing");
    const below = ROLES.filter((role) => role.level < who.level);
    return {
      enabled: true,
      ...month(),
      mine: { limit: null, source: null, used: 0 },
      wallet: manager ? { limit: state.wallet, used: 0 } : null,
      roles: manager
        ? below.map((role) => ({ ...role, monthly_credits: state.roles.get(role.code) ?? null }))
        : null,
      people: manager
        ? [...state.people.entries()].map(([email, credits]) => {
            const account = USERS.find((user) => user.email === email);
            return {
              user_id: email,
              name: account?.name ?? "",
              email,
              role_code: who.roleOf(email) ?? "",
              monthly_credits: credits,
              used: 0,
            };
          })
        : null,
    };
  };

  const setCap = (who: AiWho, body: Record<string, unknown>): Reply => {
    if (who.organizationId === null || !who.can("organization.billing")) return refuse(403, null);
    const credits = body.monthly_credits;
    if (credits !== null && !isCount(credits, 0)) return refuse(400, null, "monthly_credits");
    const state = capsOf(who.organizationId);
    const below = (code: string | null) =>
      ROLES.some((role) => role.code === code && role.level < who.level);
    if (body.scope === "wallet") state.wallet = credits;
    else if (body.scope === "role") {
      if (typeof body.subject !== "string" || !below(body.subject)) return refuse(403, null);
      state.roles.set(body.subject, credits);
    } else if (body.scope === "user") {
      if (typeof body.subject !== "string" || !below(who.roleOf(body.subject)))
        return refuse(403, null);
      if (credits === null) state.people.delete(body.subject);
      else state.people.set(body.subject, credits);
    } else return refuse(400, null, "scope");
    return ok(capsView(who));
  };

  const route = (call: Call, who: AiWho): Reply | null => {
    if (!on) return null;
    const { method, path, body } = call;
    if (path === "/me/credits/caps") {
      if (method === "GET") return ok(capsView(who));
      if (method === "PUT") return setCap(who, body);
    }
    if (method === "GET" && path === "/ai/tiers")
      return ok({
        plan: "free",
        tiers: [
          { tier: "standard", available: true, reason: null },
          { tier: "advanced", available: false, reason: "not_in_plan" },
        ],
        picker,
        models: picker === "models" ? MODELS : null,
      });
    const fromSources = sources.route(call, {
      organizationId: who.organizationId,
      email: who.user.email,
      name: who.user.name,
      can: who.can,
    });
    if (fromSources !== null) return fromSources;
    // Step 7: the use of the AI, mine, of the company or of the platform
    const used = usage.route(call, {
      organizationId: who.organizationId,
      seesCompany: who.can("ai.usage_organization"),
      platform: who.user.role.system_key === "super_admin",
    });
    if (used !== null) return used;
    // P14 and P15: a form written by the AI, my latest calls, and the search in what the person may open
    const completed = complete.route(call, {
      email: who.user.email,
      owner: `${who.organizationId ?? "-"}:${who.user.email}`,
      can: who.can,
    });
    if (completed !== null) return completed;
    const read = (readable: string): unknown => {
      const asks = { method: "GET", path: readable, query: new URLSearchParams(), body: {} };
      const found = route(asks, who);
      return found?.status === 200 ? (found.body as { data: unknown }).data : null;
    };
    const found = search.route(call, { canSearch: who.can("ai.get_all"), read });
    if (found !== null) return found;
    // 5b: the models of the agents and their exams, only for the super admin
    if (path === "/ai/exams")
      return exams.route(method, body, who.user.role.system_key === "super_admin");
    // 4c: what the AI may use, per company; a question of the chat uses what it resolves to (or is refused)
    if (path === "/ai/knowledge")
      return knowledge.route(method, body, who.organizationId, who.can("ai.knowledge"));
    // 5c: the tasks; using one is a question the backend writes
    const tasker: TaskWho = {
      email: who.user.email,
      organizationId: who.organizationId,
      role: who.roleOf(who.user.email),
      manages: who.organizationId !== null && who.can("ai.tasks"),
      app: knowledge.usesApp(who.organizationId),
    };
    const fromTasks = tasks.route(method, path, body, tasker);
    if (fromTasks !== null) return fromTasks;
    if (method === "POST" && path === "/ai/chat") {
      // As the backend: a model is picked only when the app shows them, and only one of its list
      if (
        body.model !== undefined &&
        (picker !== "models" || !MODELS.some((model) => model.id === body.model))
      )
        return refuse(400, null, "model");
      asked = { tier: body.tier ?? null, model: body.model ?? null };
    }
    if (method === "POST" && path === "/ai/chat" && body.task !== undefined) {
      const prepared = tasks.prepare(body.task, tasker);
      if ("status" in prepared) return prepared;
      Object.assign(body, prepared.uses, { message: prepared.message });
      chat.keepTask(prepared.message, prepared.used);
    }
    // 3.1.27: what an agent may look in, with the policy of the company
    if (method === "POST" && path === "/ai/runs") {
      const looks = knowledge.resolveRun(who.organizationId, body, agents.knowledgeOf(body.agent));
      if ("refused" in looks) return looks.refused;
      Object.assign(body, { knowledge: looks.use });
    }
    const asking =
      method === "POST" &&
      (path === "/ai/chat" || /^\/ai\/conversations\/[^/]+\/regenerate$/.test(path));
    const resolved = asking ? knowledge.resolve(who.organizationId, body) : null;
    if (resolved !== null && "refused" in resolved) return resolved.refused;
    // 4d: the rules of the company; a question out of bounds answers only `done`, not stored
    const ruled = rules.route(
      method,
      path,
      call.query,
      body,
      who.organizationId,
      who.can("ai.rules"),
    );
    if (ruled !== null) return ruled;
    if (method === "POST" && path === "/ai/chat" && typeof body.message === "string") {
      const conversationId = typeof body.conversation_id === "string" ? body.conversation_id : null;
      const person = { id: who.user.email, name: who.user.name };
      const stopped = rules.check(who.organizationId, body.message, conversationId, person);
      if (stopped !== null) return stopped;
    }
    const use = resolved?.use ?? { sources: true, general: true, web: false, app: false };
    const owner = `${who.organizationId ?? "-"}:${who.user.email}`;
    if (path === "/ai/agents" || path === "/ai/runs" || path.startsWith("/ai/runs/")) {
      agentsSpace = who.organizationId;
      return agents.route(call, owner, { id: who.user.email, name: who.user.name });
    }
    // The conversations are of the person in the company entered (or in their account)
    const reply = chat.route(call, owner, use, (email) => who.roleOf(email) !== null);
    if (reply !== null && method === "GET" && path === "/ai/features") {
      const data = (
        reply.body as { data: { features: Record<string, string>; search_mode: string } }
      ).data;
      data.features.agents = agentsPiece;
      data.features.tasks = tasks.piece();
      data.features.search = search.piece();
      data.features.complete = complete.piece();
      data.search_mode = search.mode();
    }
    return reply;
  };

  /** `/__ai`: `on` turns the module on; `chat` (`ok`, `cap`, `slow`) says how the next questions are answered. */
  const control = (body: Record<string, unknown>) => {
    if (typeof body.on === "boolean") on = body.on;
    if (body.picker === "models" || body.picker === "tiers") picker = body.picker;
    if (body.agents === "on" || body.agents === "off" || body.agents === "not_in_plan")
      agentsPiece = body.agents;
    // A source already there, for a suite that only reads it (`source` is its name, in `org-1`)
    if (typeof body.source === "string")
      sources.route(
        {
          method: "POST",
          path: "/rag/documents",
          query: new URLSearchParams(),
          body: { source: body.source, text: body.source },
        },
        { organizationId: "org-1", email: "", name: "Lucía Mora", can: () => true },
      );
    return {
      on,
      agents: agentsPiece,
      asked,
      invited: agents.invited(),
      ...chat.control(body),
      ...knowledge.control(body),
      ...tasks.control(body),
      ...search.control(body),
      ...complete.control(body),
    };
  };

  return {
    reset,
    route,
    control,
    isOn: () => on,
    taskTitle: tasks.titleOf,
    given: chat.given,
    /** The AI of the super admin, for "Complete with AI" in what the platform writes. */
    givenTo: complete.given,
  };
}
