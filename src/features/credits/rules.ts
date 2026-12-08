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
  expiringSoon: readonly ExpiringView[];
}

/** One row of the ledger: a movement, with the wallet as it was right after it. */
export interface LedgerRow {
  id: number;
  type: string;
  /** Signed: positive adds, negative takes. */
  amount: number;
  balanceAfter: number;
  reservedAfter: number;
  availableAfter: number;
  reason: string | null;
  reference: string | null;
  createdAt: string;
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

/** The kinds of movement of the ledger (the backend's list), each with a text in the messages. */
export const LEDGER_TYPES = [
  "adjust",
  "reserve",
  "release",
  "consume",
  "grant",
  "purchase",
  "expire",
  "refund",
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

/**
 * "Low credits": what is available is under 10 % of the last pack the owner bought. Without a purchase there is no pack to
 * compare to, so there is no notice (a plan gives credits every period; the notice is for who buys more).
 */
export const LOW_CREDITS_PERCENT = 10;

export function isLowCredits(available: number, lastPackCredits: number | null): boolean {
  if (lastPackCredits === null || lastPackCredits <= 0) return false;
  return available * 100 < lastPackCredits * LOW_CREDITS_PERCENT;
}

/** The address of the checkout that buys a pack (the same checkout of the plans: `priceId` carries the id of the pack). */
export const packCheckoutHref = (packId: number): string =>
  `/billing/checkout?kind=pack&price=${String(packId)}`;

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

/** The address of a page of the history, filtered by `type` (`null`: all). The first page carries no `page`. */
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
