/**
 * The notices the platform sends by itself (backend 2.1r.2): one row per notice and active language from the start, with
 * the original text until the owner writes theirs (`customized`), the data each one may carry (`variables`, with an
 * example) and, for a notice of the code of the project that did not declare them, no way to change it (`editable`).
 * They are in the list only when a test asks for them (`/__notices`). Test-only.
 */

export interface NoticeVariable {
  name: string;
  example: string;
}
type Row = Record<string, unknown> & { id: number; code: string; language: string };

const ORIGINAL = {
  subject: "{title}",
  email_message: "{details}",
  notification_message: "{short}",
};
const TEXTS = ["subject", "email_message", "notification_message"] as const;

/** The whole original texts of "a plan started", with sample data, as each language reads them. */
const ACTIVATED: Record<string, { title: string; details: string; short: string }> = {
  en: {
    title: "Your Pro plan is active",
    details:
      "Your Pro plan is active from today. Your next payment, $19.00, is on January 10, 2027.",
    short: "Your Pro plan is active. Next payment: January 10, 2027.",
  },
  es: {
    title: "Tu plan Pro está activo",
    details:
      "Tu plan Pro está activo desde hoy. Tu próximo pago, US$19.00, es el 10 de enero de 2027.",
    short: "Tu plan Pro está activo. Próximo pago: 10 de enero de 2027.",
  },
  "pt-BR": {
    title: "Seu plano Pro está ativo",
    details:
      "Seu plano Pro está ativo desde hoje. Seu próximo pagamento é em 10 de janeiro de 2027.",
    short: "Seu plano Pro está ativo.",
  },
  "zh-CN": {
    title: "你的 Pro 套餐已生效",
    details: "你的 Pro 套餐从今天起生效。下一次付款日期是 2027 年 1 月 10 日。",
    short: "你的 Pro 套餐已生效。",
  },
  ja: {
    title: "Pro プランが有効になりました",
    details: "Pro プランは本日から有効です。次回のお支払いは 2027 年 1 月 10 日です。",
    short: "Pro プランが有効になりました。",
  },
};

/** The rows of the notices in every active language. */
export function noticeRows(languages: readonly string[]): Row[] {
  const rows: Row[] = [];
  const base = {
    type: "BILLING",
    is_system: true,
    required_send_email: 1,
    text_from_email_message_json: 0,
    created_date: "2026-01-10T10:00:00Z",
    customized: false,
    ...ORIGINAL,
  };
  for (const language of languages) {
    const texts = ACTIVATED[language] ?? ACTIVATED.en ?? {};
    rows.push({
      ...base,
      id: 100 + rows.length,
      code: "SUBSCRIPTION_ACTIVATED",
      language,
      editable: true,
      variables: [
        { name: "plan", example: "Pro" },
        ...Object.entries(texts).map(([name, example]) => ({ name, example })),
      ],
    });
  }
  for (const language of languages)
    rows.push({
      ...base,
      id: 100 + rows.length,
      code: "ORDER_SHIPPED",
      type: "GENERAL",
      language,
      subject: "Your order is on its way",
      email_message: "It arrives tomorrow.",
      notification_message: "Your order is on its way",
      editable: false,
      variables: [],
    });
  return rows;
}

export const isNotice = (row: Record<string, unknown>): boolean =>
  typeof row.customized === "boolean";

/** The answer `400` of an edit of a notice, or `null` after writing it. `body`: what the form sends. */
export function editNotice(
  row: Record<string, unknown>,
  body: Record<string, unknown>,
): { reason: string; errors: { field: string; code: string; params: object }[] } | null {
  const fixed = (field: string) => ({
    field,
    code: "invalid",
    params: { reason: "not_editable" },
  });
  if (row.editable !== true) return { reason: "not_editable", errors: [fixed("id")] };
  const other = Object.keys(body).filter(
    (key) => !TEXTS.some((text) => text === key) && body[key] !== row[key],
  );
  if (other.length > 0) return { reason: "not_editable", errors: other.map(fixed) };
  const known = (row.variables as NoticeVariable[]).map((item) => item.name);
  const errors = TEXTS.flatMap((field) => {
    const text = typeof body[field] === "string" ? body[field] : "";
    const unknown = [...text.matchAll(/\{([A-Za-z0-9_]+)\}/g)].find(
      (found) => !known.includes(found[1] ?? ""),
    );
    return unknown === undefined
      ? []
      : [
          {
            field,
            code: "invalid",
            params: {
              reason: "unknown_variable",
              variable: unknown[0],
              allowed: known.map((name) => `{${name}}`).join(", "),
            },
          },
        ];
  });
  if (errors.length > 0) return { reason: "unknown_variable", errors };
  for (const field of TEXTS) if (typeof body[field] === "string") row[field] = body[field];
  // The same text as the original is still the original
  row.customized = TEXTS.some((field) => row[field] !== ORIGINAL[field]);
  return null;
}

/** The original text again, in the language of this version. */
export function restoreNotice(row: Record<string, unknown>): void {
  Object.assign(row, ORIGINAL, { customized: false });
}
