import { TEMPLATE_OPTIONS } from "./notification-templates";
import type { Call, Reply } from "./platform";

/**
 * "Complete with AI" in the mock backend (`GET /ai/forms`, `POST /ai/forms/:key/complete`, backend 3.1.12) and my latest
 * calls (`GET /ai/usage`), with the shapes and the refusals of the real one. The only form is the notification, as in the
 * real one, and its proposal has every language of the platform. `complete` of `/__ai` is the piece (`on`, `off`,
 * `not_in_plan`); it also gives the AI to the super admin, who writes the notifications (without it the other suites see
 * no AI there). As in the real one (3.2.3), that form is of the platform: it needs no plan and charges nothing;
 * `complete_charged: true` makes it a form of a customer. `complete_next: "cap"` answers the next one with the 402 of who has no credits, and `chat_cost` with
 * `owner` is a question of the chat they made before. Test-only.
 */

const SUPER_ADMIN = "sam.super@example.com";
const GIVEN = ["ai.create", "ai.get_all", "ai.get_by_id"];
const FORM = "notification.template";
const MAX_CHARS = 4000;
/** What a proposal costs. */
const CREDITS = 3;

const answer = (status: number, message: string, data: unknown, more = {}): Reply => ({
  status,
  body: {
    status: { id: status === 200 ? 1 : status, message, http_code: status },
    data,
    info: status === 200 ? "Success" : "INTERNAL-ONLY ai form",
    ...more,
  },
});
const ok = (data: unknown): Reply => answer(200, "Success", data);

type Piece = "on" | "off" | "not_in_plan";
type Texts = Readonly<Record<string, string>>;

const PROPOSAL = {
  subject: {
    en: "Welcome to Panadería Luna",
    es: "Te damos la bienvenida a Panadería Luna",
    "pt-BR": "Boas-vindas à Panadería Luna",
    "zh-CN": "欢迎来到 Panadería Luna",
    ja: "Panadería Lunaへようこそ",
  },
  notification_message: {
    en: "This week bread is 10% off.",
    es: "Esta semana el pan tiene 10 % de descuento.",
    "pt-BR": "Nesta semana o pão está com 10% de desconto.",
    "zh-CN": "本周面包九折。",
    ja: "今週はパンが10%引きです。",
  },
  email_message: {
    en: "Thank you for joining us. This week bread is 10% off in every shop.",
    es: "Gracias por unirte. Esta semana el pan tiene 10 % de descuento en todas las tiendas.",
    "pt-BR": "Obrigado por se juntar a nós. Nesta semana o pão está com 10% de desconto nas lojas.",
    "zh-CN": "感谢您的加入。本周所有门店面包九折。",
    ja: "ご登録ありがとうございます。今週は全店でパンが10%引きです。",
  },
} satisfies Record<string, Texts>;

export interface CompleteWho {
  email: string;
  /** Whose rows `GET /ai/usage` reads: `<company>:<email>`. */
  owner: string;
  can: (permission: string) => boolean;
}

export function createAiCompleteMock(languages: () => string[]) {
  let piece: Piece = "on";
  let given = false;
  let next: "ok" | "cap" = "ok";
  /** A form of a customer: by plan, and paid with credits. */
  let charged = false;
  const calls: { owner: string; purpose: string; credits: number; date: string }[] = [];

  const reset = () => {
    piece = "on";
    given = false;
    next = "ok";
    charged = false;
    calls.length = 0;
  };

  const field = (name: string, type: string, max: number) => ({
    name,
    type,
    translatable: true,
    max_length: max,
  });
  const form = () => ({
    key: FORM,
    module: "notification",
    description: "A notification of the application to its users",
    charged,
    fields: [
      field("subject", "text", 100),
      field("notification_message", "long_text", 800),
      field("email_message", "long_text", 800),
      field("action_text", "text", 40),
      { name: "type", type: "choice", translatable: false, options: TEMPLATE_OPTIONS.types },
      { name: "required_send_email", type: "boolean", translatable: false },
    ],
    languages: languages(),
  });

  const complete = (body: Record<string, unknown>, who: CompleteWho): Reply => {
    const { description, values } = body;
    const wrong = (name: string, code: string) =>
      answer(400, "Bad Request", { errors: [{ field: name, code }] });
    if (typeof description !== "string" || description.trim() === "")
      return wrong("description", "required");
    if (description.length > MAX_CHARS) return wrong("description", "too_long");
    if (
      values !== undefined &&
      values !== null &&
      (typeof values !== "object" || Array.isArray(values))
    )
      return wrong("values", "invalid");
    if (next === "cap") {
      next = "ok";
      return answer(402, "Payment Required", {
        reason: "credit_cap",
        cap: "wallet",
        source: "wallet",
        limit: 100,
        used: 100,
        resets_at: new Date(Date.now() + 10 * 86_400_000).toISOString(),
      });
    }
    const active = (texts: Texts) =>
      Object.fromEntries(languages().map((language) => [language, texts[language] ?? texts.en]));
    const proposal = {
      ...Object.fromEntries(
        Object.entries(PROPOSAL).map(([name, texts]) => [name, active(texts)] as const),
      ),
      // A description that says nothing of a button leaves it empty
      action_text: null,
      type: "GENERAL",
      required_send_email: true,
    };
    calls.unshift({
      owner: who.owner,
      purpose: `form:${FORM}`,
      credits: charged ? CREDITS : 0,
      date: new Date().toISOString(),
    });
    return ok({
      form: FORM,
      proposal,
      filled: [...Object.keys(PROPOSAL), "type", "required_send_email"],
      languages: languages(),
      attempts: 1,
      usage: { input_tokens: 412, output_tokens: 296, total_tokens: 708 },
      credits: charged ? CREDITS : 0,
      model: "qwen2.5",
      provider: "ollama",
      prompt: { key: "ai.form.complete", version: 1 },
    });
  };

  const route = ({ method, path, body, query }: Call, who: CompleteWho): Reply | null => {
    if (method === "GET" && path === "/ai/usage") {
      const rows = calls.filter((call) => call.owner === who.owner);
      const size = Number(query.get("size") ?? 50);
      const credits = rows.reduce((sum, call) => sum + call.credits, 0);
      return answer(
        200,
        "Success",
        {
          scope: "user",
          totals: { calls: rows.length, errors: 0, credits },
          rows: rows.slice(0, size).map((call, index) => ({
            id: rows.length - index,
            user_id: who.email,
            purpose: call.purpose,
            operation: "structured",
            credits: call.credits,
            status: "ok",
            error_code: null,
            created_date: call.date,
          })),
        },
        { pagination: { total: rows.length, page: 1, size, total_pages: 1 } },
      );
    }
    const one = /^\/ai\/forms\/([^/]+)\/complete$/.exec(path);
    const lists = method === "GET" && path === "/ai/forms";
    if (!lists && (method !== "POST" || one === null)) return null;
    if (piece === "off") return answer(404, "Not Found", null);
    if (!who.can(lists ? "ai.get_all" : "ai.create")) return answer(403, "Forbidden", null);
    if (piece === "not_in_plan" && (charged || !who.can("notification.create")))
      return answer(403, "Forbidden", { reason: "not_in_plan", feature: "complete" });
    const fills = who.can("notification.create");
    if (lists) return ok(fills ? [form()] : []);
    if (one?.[1] !== FORM) return answer(404, "Not Found", null);
    return fills ? complete(body, who) : answer(403, "Forbidden", null);
  };

  const control = (body: Record<string, unknown>) => {
    if (body.complete === "on" || body.complete === "off" || body.complete === "not_in_plan") {
      piece = body.complete;
      given = true;
    }
    if (typeof body.complete_charged === "boolean") charged = body.complete_charged;
    if (body.complete_next === "ok" || body.complete_next === "cap") next = body.complete_next;
    // Questions of the chat somebody (`<company>:<email>`) made before, each with this cost
    if (typeof body.chat_cost === "number" && typeof body.owner === "string")
      calls.unshift({
        owner: body.owner,
        purpose: "chat",
        credits: body.chat_cost,
        date: new Date().toISOString(),
      });
    return { complete: piece, completed: calls.length };
  };

  return {
    reset,
    route,
    control,
    piece: () => piece,
    /** What the super admin may do with the AI, once a suite turned this on. */
    given: (email: string): string[] => (given && email === SUPER_ADMIN ? GIVEN : []),
  };
}
