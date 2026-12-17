import type { Kind } from "./ai-knowledge";
import type { Call, Reply } from "./platform";

/**
 * Step 5, the agents in the mock backend (backend 3.1.22): the catalog (`GET /ai/agents`), the runs of a person
 * (`/ai/runs`), their progress (`GET /ai/runs/:id/events`, Server-Sent Events) and the decisions (`continue`, `close`,
 * `cancel`, `retry`). A run works when its events are opened, as the worker of the real one does after it is queued:
 *
 * - "Do a task in the app" (`app-task`): reads the members, then waits for an approval to invite the email of the task;
 *   approving invites it (it shows in `invited()`), rejecting does not. A task with "fail" fails once; "Retry" finishes it.
 * - "Summarize a meeting" (`meeting-summary`): two steps of 3 credits; a cap under 6 pauses it at the cap, and a higher
 *   cap lets it finish.
 *
 * A task that breaks the rules of the company is refused before it starts (422 `out_of_bounds`, the message of the
 * company in `data.message`). 5b: a question of the chat that changes something is a run called `chat`
 * ([startChat]), already waiting for its approval. Test-only.
 */

const envelope = (status: number, message: string, data: unknown) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info: status === 200 ? "Success" : "INTERNAL-ONLY agents",
});
const ok = (data: unknown): Reply => ({ status: 200, body: envelope(200, "Success", data) });
const refuse = (status: number, message: string, data: unknown): Reply => ({
  status,
  body: envelope(status, message, data),
});
const sse = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

const CATALOG = {
  agents: [
    {
      name: "app-task",
      title: "Do a task in the app",
      description:
        "Tell it what to do in your words. It reads what it needs and asks you before it changes anything.",
      fields: [
        {
          name: "task",
          kind: "long_text",
          required: true,
          label: "What should it do?",
          placeholder: "Invite ana@example.com as a member",
          max: 2000,
          min: null,
          choices: null,
        },
      ],
      estimate_credits: 10,
      uses_app: true,
      asks_approval: true,
      knowledge: ["sources", "general", "web"] as Kind[],
    },
    {
      name: "meeting-summary",
      title: "Summarize a meeting",
      description:
        "From the notes or the transcript: the agreements, and the tasks with who and by when.",
      fields: [
        {
          name: "notes",
          kind: "long_text",
          required: true,
          label: "Notes of the meeting",
          placeholder: null,
          max: 20000,
          min: null,
          choices: null,
        },
      ],
      estimate_credits: 5,
      uses_app: false,
      asks_approval: false,
      knowledge: [] as Kind[],
    },
  ],
  max_credits: { default: 50, max: 100000 },
};

interface Step {
  index: number;
  agent: string;
  kind: string;
  status: string;
  summary: string;
  credits: number;
  tool_calls: { name: string; status: string }[];
}

interface Run {
  id: string;
  owner: string;
  name: string;
  input: Record<string, unknown>;
  status: "queued" | "running" | "paused" | "completed" | "failed";
  pause: { reason: string; message: string; detail: Record<string, unknown> } | null;
  steps: Step[];
  maxCredits: number | null;
  output: string | null;
  error: string | null;
  closeReason: string | null;
  createdDate: string;
  finishedDate: string | null;
  /** What the person decided on the last pause, used when the run works again. */
  decision: Record<string, unknown> | null;
  failedOnce: boolean;
  /** 5b: its conversation, and what it tells it when it ends (only a run of the chat). */
  conversationId: string | null;
  onAnswer: ((answer: string, tool: { name: string; status: string }) => void) | null;
  /** 3.1.27: what it may look in (null: its agent takes nothing). */
  knowledge: Kind[] | null;
}

/** The searches of a run, by what it may look in. */
const SEARCHES: Partial<Record<Kind, string>> = {
  sources: "search_company_files",
  web: "search_web",
};

const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;

export function createAiAgentsMock(
  stopOf: (
    text: string,
    person: { id: string; name: string },
  ) => { rule: string; message: string } | null,
) {
  const runs = new Map<string, Run>();
  const invitations: string[] = [];
  let next = 1;

  const reset = () => {
    runs.clear();
    invitations.length = 0;
    next = 1;
  };

  const credits = (run: Run) => run.steps.reduce((sum, step) => sum + step.credits, 0);

  const row = (run: Run) => ({
    id: run.id,
    name: run.name,
    status: run.status,
    user_id: run.owner,
    conversation_id: run.conversationId ?? `c-${run.id}`,
    pause: run.pause === null ? null : { ...run.pause, actions: [] },
    is_partial: run.closeReason !== null,
    close_reason: run.closeReason,
    cancel_requested: false,
    output: run.output,
    output_preview: run.output === null ? null : run.output.slice(0, 120),
    error: run.error === null ? null : { code: "ai_unavailable", message: run.error },
    steps_count: run.steps.length,
    max_credits: run.maxCredits,
    usage: { input_tokens: 0, output_tokens: 0, total_tokens: 0 },
    credits: credits(run),
    knowledge: run.knowledge,
    duration_ms: 0,
    created_date: run.createdDate,
    updated_date: run.createdDate,
    finished_date: run.finishedDate,
  });
  const full = (run: Run) => ({ ...row(run), steps: run.steps });

  const step = (
    run: Run,
    agent: string,
    status: string,
    stepCredits: number,
    tools: string[] = [],
  ): Step => {
    const made: Step = {
      index: run.steps.length,
      agent,
      kind: "agent",
      status,
      summary: status,
      credits: stepCredits,
      tool_calls: tools.map((name) => ({ name, status: "ok" })),
    };
    run.steps.push(made);
    return made;
  };

  const finish = (run: Run, output: string) => {
    run.status = "completed";
    run.pause = null;
    run.output = output;
    run.finishedDate = new Date().toISOString();
  };

  /** The run works until it pauses, ends or fails (what the worker of the real backend does). */
  const work = (run: Run) => {
    const decision = run.decision;
    run.decision = null;
    run.status = "running";
    if (run.name === "meeting-summary") {
      const cap = run.maxCredits;
      while (run.steps.length < 2) {
        if (cap !== null && credits(run) + 3 > cap) {
          run.status = "paused";
          run.pause = {
            reason: "budget",
            message: `We stopped before the cap of ${String(cap)} credits of this run.`,
            detail: { credits: "run_cap", used: credits(run), cap, needed: 3 },
          };
          return;
        }
        step(run, "summarizer", "ok", 3);
      }
      finish(
        run,
        "Agreements:\n- Ana sends the quote on Friday.\nTasks:\n- Ana: the quote, by Friday.",
      );
      return;
    }
    const task = String(run.input.task ?? "");
    if (/fail/i.test(task) && !run.failedOnce) {
      run.failedOnce = true;
      step(run, "worker", "ok", 2, ["organization_members"]);
      run.status = "failed";
      run.error = "The AI did not answer.";
      run.finishedDate = new Date().toISOString();
      return;
    }
    // 3.1.27: a change asked in the approval: the same action is proposed again with it
    if (decision !== null && typeof decision.changes === "string") {
      run.decision = null;
      run.input.changes = decision.changes;
      const before = run.steps[run.steps.length - 1];
      if (before !== undefined) {
        before.status = "ok";
        before.tool_calls = [{ name: "organization_invite", status: "changes" }];
      }
      work(run);
      return;
    }
    const email = EMAIL.exec(task)?.[0] ?? null;
    const searches = (run.knowledge ?? []).flatMap((kind) => SEARCHES[kind] ?? []);
    if (run.steps.length === 0) step(run, "worker", "ok", 2, ["organization_members", ...searches]);
    if (email === null) {
      finish(run, "Your company has 3 members.");
      return;
    }
    if (decision === null) {
      run.status = "paused";
      run.pause = {
        reason: "approval",
        message:
          'We stopped before "organization_invite", an action that changes something outside.',
        detail: {
          step: run.steps.length,
          agent: "worker",
          tool: "organization_invite",
          arguments: {
            email,
            ...(typeof run.input.changes === "string" ? { role_code: run.input.changes } : {}),
          },
          operation: "POST /organization_invitation/add",
        },
      };
      step(run, "worker", "awaiting_approval", 1);
      return;
    }
    // As the backend: the step that waited ends with its call done or rejected (same index, so it is sent again)
    const last = run.steps[run.steps.length - 1];
    if (last !== undefined && last.status === "awaiting_approval") {
      last.status = "ok";
      last.summary = "ok";
      last.tool_calls = [
        { name: "organization_invite", status: decision.approve === true ? "ok" : "rejected" },
      ];
    }
    const done = decision.approve === true;
    if (done) invitations.push(email);
    const answer = done ? `I invited ${email}.` : `I did not invite ${email}.`;
    finish(run, answer);
    run.onAnswer?.(answer, { name: "organization_invite", status: done ? "ok" : "rejected" });
  };

  /** 5b: the run of a question of the chat, as the backend makes it: one step done and the next one waiting. */
  const startChat = (
    owner: string,
    conversationId: string,
    task: string,
    onAnswer: NonNullable<Run["onAnswer"]>,
  ) => {
    const run: Run = {
      id: `run-${String(next++)}`,
      owner,
      name: "chat",
      input: { task },
      status: "queued",
      pause: null,
      steps: [],
      maxCredits: null,
      output: null,
      error: null,
      closeReason: null,
      createdDate: new Date().toISOString(),
      finishedDate: null,
      decision: null,
      failedOnce: true,
      conversationId,
      onAnswer,
      knowledge: null,
    };
    runs.set(run.id, run);
    work(run);
    return row(run);
  };
  /** What the agent [name] may look in if the person lets it. */
  const knowledgeOf = (name: unknown): readonly Kind[] =>
    CATALOG.agents.find((agent) => agent.name === name)?.knowledge ?? [];
  /** The runs of a conversation, as `GET /ai/conversations/:id` lists them. */
  const ofConversation = (conversationId: string) =>
    [...runs.values()].filter((run) => run.conversationId === conversationId).map(row);

  /** `GET /ai/runs/:id/events?after=`: works the run if it waits for its worker, then its new steps and its end. */
  const events = (run: Run, after: number | null): Reply => {
    if (run.status === "queued") work(run);
    const pieces = run.steps
      .filter((item) => after === null || item.index > after)
      .map((item) => sse("step", item));
    return {
      status: 200,
      body: null,
      stream: {
        delayMs: 120,
        pieces,
        last: () =>
          run.status === "paused"
            ? sse("pause", row(run))
            : run.status === "failed"
              ? sse("error", { message: run.error })
              : sse("done", row(run)),
      },
    };
  };

  const route = (call: Call, owner: string, person: { id: string; name: string }): Reply | null => {
    const { method, path, body, query } = call;
    if (method === "GET" && path === "/ai/agents") return ok(CATALOG);
    if (path === "/ai/runs") {
      if (method === "GET") {
        const mine = [...runs.values()].filter((run) => run.owner === owner).reverse();
        return {
          status: 200,
          body: {
            ...envelope(200, "Success", mine.map(row)),
            pagination: { total: mine.length, page: 1, size: 50, total_pages: 1 },
          },
        };
      }
      if (method !== "POST") return null;
      const agent = CATALOG.agents.find((item) => item.name === body.agent);
      if (agent === undefined) return refuse(400, "Unknown agent", { reason: "unknown_agent" });
      const input =
        typeof body.input === "object" && body.input !== null
          ? (body.input as Record<string, unknown>)
          : {};
      const text = String(input[agent.fields[0]?.name ?? ""] ?? "").trim();
      if (text === "")
        return refuse(400, `"${agent.fields[0]?.name ?? ""}" is required`, { reason: "invalid" });
      const stopped = stopOf(text, person);
      if (stopped !== null)
        // As the real backend: the status says "Unprocessable Entity" and the message of the company is in data.message
        return refuse(422, "Unprocessable Entity", {
          reason: "out_of_bounds",
          message: stopped.message,
          stopped: { rule: stopped.rule, stage: "question" },
          rules_credits: 0,
        });
      const same = [...runs.values()].find(
        (item) =>
          item.owner === owner &&
          item.name === agent.name &&
          item.status !== "completed" &&
          item.status !== "failed" &&
          agent.fields.every(
            (field) => String(item.input[field.name] ?? "") === String(input[field.name] ?? ""),
          ),
      );
      if (same !== undefined && body.again !== true)
        return refuse(409, "This same work is already being done", {
          reason: "same_run",
          run_id: same.id,
        });
      const run: Run = {
        id: `run-${String(next++)}`,
        owner,
        name: agent.name,
        input,
        status: "queued",
        pause: null,
        steps: [],
        maxCredits:
          typeof body.max_credits === "number" ? body.max_credits : CATALOG.max_credits.default,
        output: null,
        error: null,
        closeReason: null,
        createdDate: new Date().toISOString(),
        finishedDate: null,
        decision: null,
        failedOnce: false,
        conversationId: null,
        onAnswer: null,
        knowledge: Array.isArray(body.knowledge) ? (body.knowledge as Kind[]) : null,
      };
      runs.set(run.id, run);
      return ok(full(run));
    }
    const match = /^\/ai\/runs\/([^/]+)(?:\/(events|continue|close|cancel|retry))?$/.exec(path);
    if (match === null) return null;
    const run = runs.get(decodeURIComponent(match[1] ?? ""));
    if (run === undefined || run.owner !== owner)
      return refuse(404, "Not found", { reason: "not_found" });
    const action = match[2];
    if (action === undefined) return method === "GET" ? ok(full(run)) : null;
    if (action === "events") {
      const raw = query.get("after");
      return events(run, raw === null ? null : Number(raw));
    }
    if (method !== "POST") return null;
    if (action === "retry") {
      if (run.status !== "failed")
        return refuse(409, "The run did not fail", { reason: "not_failed" });
      run.status = "queued";
      run.error = null;
      run.finishedDate = null;
      return ok(full(run));
    }
    if (action === "cancel" || action === "close") {
      if (run.status === "completed" || run.status === "failed")
        return refuse(409, "The run ended", { reason: "finished" });
      if (action === "close" && run.status !== "paused")
        return refuse(409, "The run is not paused", { reason: "not_paused" });
      run.closeReason = action === "cancel" ? "canceled" : "closed";
      finish(run, "What it did before it stopped.");
      return ok(full(run));
    }
    if (run.status !== "paused" || run.pause === null)
      return refuse(409, "The run is not paused", { reason: "not_paused" });
    if (run.pause.reason === "approval" && typeof body.approve !== "boolean")
      return refuse(400, '"approve" is required', { reason: "invalid" });
    if (run.pause.detail.credits === "run_cap") {
      const used = credits(run);
      if (typeof body.max_credits !== "number" || body.max_credits <= used)
        return refuse(400, `"max_credits" must be more than ${String(used)}`, {
          reason: "invalid",
        });
      run.maxCredits = body.max_credits;
    }
    run.decision = body;
    run.pause = null;
    run.status = "queued";
    return ok(full(run));
  };

  return { reset, route, startChat, ofConversation, knowledgeOf, invited: () => [...invitations] };
}
