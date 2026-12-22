import type { Translations } from "@/lib/i18n/translations";

/**
 * The rules of the credits screens (specs/100-phase-2-saas.md, section 4.7). Pure. Every number is the backend's: the
 * ring only splits what `GET /me/credits` says, and the ledger rows are shown as they come.
 */

export interface ExpiringView {
  credits: number;
  /** ISO date the credits expire. */
  expiresAt: string;
}

/** `GET /me/credits`: the wallet of the owner (the person, or the company in a multi-company app). */
export interface WalletView {
  ownerType: "user" | "organization";
  ownerId: string;
  balance: number;
  reserved: number;
  available: number;
  /** What the available ones are part of: the credits of the period (used or not) and of the packs not used up. */
  total: number;
  /** Most of them are used (80 % by default): the backend decides it, so the screen and the notice say the same. */
  low: boolean;
  expiringSoon: readonly ExpiringView[];
  /** The space of a client whose agency pays the credits: who pays, and none of its numbers. `null` for everybody else. */
  paidByAgency: AgencyPaysView | null;
}

/** The credits a client uses are the ones of its agency: there is nothing to buy or to choose here. */
export interface AgencyPaysView {
  name: string;
  /** `false`: none are left, the agency has to add more. */
  hasCredits: boolean;
  usedThisMonth: number;
}

/** `GET /me/credits/clients`: how much of the credits of an agency each client used this month. */
export interface ClientsUseView {
  /** `false`: each client has credits of its own (a setting of the platform), so there is nothing to show. */
  shared: boolean;
  total: number;
  /** What the agency used itself. */
  own: number;
  clients: readonly { id: string; name: string; used: number }[];
}

/** One row of the ledger: a movement, with the wallet as it was right after it. */
export interface LedgerRow {
  id: number;
  type: string;
  /** Signed: positive adds, negative takes. */
  amount: number;
  /** `null` in the space of a client whose agency pays: they are the numbers of the agency. */
  balanceAfter: number | null;
  availableAfter: number | null;
  reason: string | null;
  reference: string | null;
  /** The code of the action that held or spent the credits (`product_description`); `null` for the rest (AI calls, plans, packs). */
  action: string | null;
  /** The client of the agency that used the credits; `null`: the owner of the wallet. */
  usedBy: string | null;
  createdAt: string;
  /** The payment of a purchase (backend 2.1x); `null` for every other movement. */
  payment: LedgerPayment | null;
  /** What was paid, written by the page in its language ("US$9.99"); `null` when nothing was paid. */
  paid?: string | null;
}

/** The payment behind a purchase of credits: what, how and its receipt. Amount in minor units. */
export interface LedgerPayment {
  id: number;
  reference: string | null;
  amount: number;
  amountDisplay: string;
  currency: string;
  status: string;
  /** The receipt to open and download; `null` when this person may not read receipts or there is none. */
  receiptId: string | null;
  method: { type: string; brand: string; last4: string | null } | null;
}

/** One page of the ledger. */
export interface LedgerPage {
  rows: LedgerRow[];
  total: number;
  page: number;
  size: number;
}

/** A pack on sale (`GET /me/credits/packs`): what the platform sells. Price in minor units. */
export interface PackView {
  id: number;
  name: string;
  credits: number;
  price: number;
  currency: string;
  isActive: boolean;
  sortOrder: number;
}

/** A pack as the platform sees it (`/credit_pack/*`): the inactive ones too. */
export interface PackAdminView extends PackView {
  /** The name in other languages (`{}`: none). */
  translations: Translations;
}

/**
 * The kinds of movement of the ledger (the backend's list), each with a text in the messages: first what a person looks for.
 * The last two are not credits that came or went, only credits kept apart while the AI works: "all" leaves them out.
 */
export const LEDGER_TYPES = [
  "consume",
  "grant",
  "purchase",
  "overage",
  "expire",
  "refund",
  "adjust",
  "reserve",
  "release",
] as const;
export type LedgerType = (typeof LEDGER_TYPES)[number];

export const isLedgerType = (value: string): value is LedgerType =>
  (LEDGER_TYPES as readonly string[]).includes(value);

/** The key of the text of a type: its own, or "adjust" for a type this web does not know yet (a new backend one). */
export const ledgerTypeKey = (type: string): LedgerType => (isLedgerType(type) ? type : "adjust");

/** Rows of the ledger on a page: short enough to read, long enough to show a whole reserve-release-consume story. */
export const HISTORY_SIZE = 10;

/**
 * The parts of the ring, from the numbers of the backend: what is held for AI calls in course (`reserved`), what is
 * available and expires soon (never more than what is available), and the rest that is available. They always add up
 * to the balance, so the ring and the numbers beside it say the same.
 */
export interface RingParts {
  reserved: number;
  expiring: number;
  free: number;
  /** The balance the three add up to. */
  total: number;
}

export function ringOf(wallet: WalletView): RingParts {
  const available = Math.max(0, wallet.available);
  const reserved = Math.max(0, wallet.reserved);
  const expiringSum = wallet.expiringSoon.reduce((sum, item) => sum + Math.max(0, item.credits), 0);
  const expiring = Math.min(expiringSum, available);
  return {
    reserved,
    expiring,
    free: available - expiring,
    total: available + reserved,
  };
}

/** The share of a part in the ring, 0 to 100 (an empty wallet has no share). */
export const shareOf = (part: number, total: number): number =>
  total <= 0 ? 0 : Math.round((part / total) * 1000) / 10;

/** The nearest date among the credits that expire soon: the one the page says first. `null`: nothing expires soon. */
export function nextExpiry(wallet: Pick<WalletView, "expiringSoon">): ExpiringView | null {
  const sorted = [...wallet.expiringSoon].sort(
    (a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt),
  );
  return sorted[0] ?? null;
}

/** What a movement was for, each with its words in the messages (`credits.wallet.what.*`). */
export const LEDGER_USES = [
  "chat",
  "web",
  "memory",
  "agent",
  "task",
  "form",
  "report",
  "customerChat",
  "documents",
  "action",
  "ai",
  "notUsed",
  "plan",
  "pack",
  "overage",
  "refund",
  "expire",
] as const;
export type LedgerUse = (typeof LEDGER_USES)[number];

/** The purposes of the AI calls, as the backend writes them ("customer_chat:search"), and what they are for a person. */
const PURPOSES: readonly (readonly [RegExp, LedgerUse])[] = [
  [/^chat:web/, "web"],
  [/^chat:memory/, "memory"],
  [/^chat/, "chat"],
  [/^(agent|run)/, "agent"],
  [/^(task|structured)/, "task"],
  [/^form/, "form"],
  [/^report/, "report"],
  [/^customer_chat/, "customerChat"],
  [/^(rag|embed|search)/, "documents"],
];

/**
 * What a movement was for, in place of the reason the backend writes for its own records ("chat ollama/qwen2.5:7b", "plan:pro",
 * "pack 3"). `null`: a correction of the platform, whose reason a person wrote and is shown as it is.
 */
export function ledgerUseOf(row: Pick<LedgerRow, "type" | "reason" | "action">): LedgerUse | null {
  const reason = row.reason ?? "";
  if (row.type === "adjust") return null;
  if (row.action !== null) return "action";
  if (row.type === "grant") return "plan";
  if (row.type === "purchase") return "pack";
  if (row.type === "overage" || row.type === "refund" || row.type === "expire") return row.type;
  if (row.type === "release" && reason.startsWith("the call")) return "notUsed";
  return PURPOSES.find(([pattern]) => pattern.test(reason))?.[1] ?? "ai";
}

/** A rate (`/ai_credit_rate/*`): credits per million tokens of one provider and model (`*` = any). Used from phase 3 on. */
export interface RateView {
  id: number;
  provider: string;
  model: string;
  inputPerMillion: number;
  outputPerMillion: number;
  cachedInputPerMillion: number | null;
}

/** The default rate (`*` / `*`) answers for every model without its own rate: the backend never deletes it. */
export const isDefaultRate = (rate: Pick<RateView, "provider" | "model">): boolean =>
  rate.provider === "*" && rate.model === "*";

/** What one action of the app costs (`GET /me/credits/prices`): only the ones that charge today are listed. */
export interface ActionPriceView {
  code: string;
  name: string;
  description: string | null;
  credits: number;
}

/** The price of an action as the platform sees it (`/credit_action_price/*`): also the free ones. */
export interface ActionPriceAdminView extends ActionPriceView {
  id: number;
  isActive: boolean;
  /** `false`: the code of the app no longer declares the action, so nothing charges it. */
  declared: boolean;
  /** The name and the description in other languages (`{}`: none). */
  translations: Translations;
}

/** An action that is off, or costs 0, is free: nothing is held and nothing is charged. */
export const isFreeAction = (price: Pick<ActionPriceAdminView, "isActive" | "credits">): boolean =>
  !price.isActive || price.credits === 0;

/**
 * What a movement of the ledger says of its action: the name of the price list, else the name it had when it was charged (the
 * reason of that movement; a price that is off is not in the list). `null`: only its code is known, which no person reads.
 */
export function actionNameOf(
  { action, reason }: Pick<LedgerRow, "action" | "reason">,
  prices: readonly Pick<ActionPriceView, "code" | "name">[],
): string | null {
  if (action === null) return null;
  const known = prices.find((price) => price.code === action)?.name;
  const then = reason === null || reason === action || reason.startsWith("action:") ? null : reason;
  return known ?? then;
}

export const ACTION_NAME_MAX = 150;
export const ACTION_DESCRIPTION_MAX = 500;
/** The biggest price the form takes: the same limit as the rates (a whole number the backend can keep). */
export const ACTION_CREDITS_MAX = 2 ** 31 - 1;

/**
 * The credits of an action as a person wrote them: a whole number from 0, or `null`. A Japanese or Chinese keyboard writes
 * full-width digits ("５"): they are the same number.
 */
export function parseCredits(text: string): number | null {
  const clean = text.normalize("NFKC").trim();
  if (!/^\d{1,10}$/.test(clean)) return null;
  const credits = Number(clean);
  return credits <= ACTION_CREDITS_MAX ? credits : null;
}

export const ADJUST_REASON_MAX = 250;

export type AdjustProblem = "amount" | "reason";

/**
 * The adjust of a wallet, checked before it is sent: a whole number other than 0 (negative takes credits) and a reason
 * (it is written in the ledger and in the audit). The backend checks it again.
 */
export function parseAdjust(
  amountText: string,
  reasonText: string,
): { ok: true; amount: number; reason: string } | { ok: false; problem: AdjustProblem } {
  const text = amountText.trim().replace(/^\+/, "");
  const amount = Number(text);
  if (text === "" || !Number.isSafeInteger(amount) || amount === 0)
    return { ok: false, problem: "amount" };
  const reason = reasonText.trim();
  if (reason === "" || reason.length > ADJUST_REASON_MAX) return { ok: false, problem: "reason" };
  return { ok: true, amount, reason };
}

/** The address of a page of the history, filtered by `type` (`null`: everything but what was only kept apart). The first page carries no `page`. */
export function historyHref(type: string | null, page: number): string {
  const params = new URLSearchParams();
  if (type !== null) params.set("type", type);
  if (page > 1) params.set("page", String(page));
  const text = params.toString();
  return text === "" ? "/credits" : `/credits?${text}`;
}

/** What the address asks of the history: a known `type` (or none) and a page from 1 to 10 000. */
export function parseHistoryQuery(query: Readonly<Record<string, string | string[] | undefined>>): {
  type: LedgerType | null;
  page: number;
} {
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const type = first(query.type);
  const page = Number(first(query.page));
  return {
    type: type !== undefined && isLedgerType(type) ? type : null,
    page: Number.isInteger(page) && page >= 1 && page <= 10_000 ? page : 1,
  };
}

/** The attempt of an adjust that is kept while its answer is lost: the same data keeps its key, other data is a new attempt. */
export interface AdjustAttempt {
  key: string;
  amount: string;
  reason: string;
}

export function adjustAttemptFor(
  kept: AdjustAttempt | null,
  amount: string,
  reason: string,
  newKey: () => string,
): AdjustAttempt {
  return kept !== null && kept.amount === amount && kept.reason === reason
    ? kept
    : { key: newKey(), amount, reason };
}
