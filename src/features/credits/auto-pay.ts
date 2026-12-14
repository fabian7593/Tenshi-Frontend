import type { PackView } from "./rules";

/**
 * What the wallet does by itself when the credits run out (`/me/credits/auto-pay`, backend 3.1.3), the way Claude sells
 * extra usage: a pack bought by itself when few credits are left, with a most per month (prepaid), or the AI goes on up
 * to a limit and the debt is charged by packs and when the month ends (overage). One way at a time, both with the
 * principal card. Pure: the card of the wallet screen and the summary of the company screen read it.
 */

export type AutoPayMode = "top_up" | "overage";

/** What is chosen and what may be chosen (`GET /me/credits/auto-pay`). */
export interface AutoPayView {
  /** top_up: a pack is bought by itself; overage: used now and paid later; null: none. */
  mode: AutoPayMode | null;
  active: boolean;
  /** A charge failed: the AI waits until it is charged again. */
  paused: boolean;
  pauseReason: string | null;
  packId: number | null;
  threshold: number;
  maxPerMonth: number;
  overageLimit: number;
  /** Overage: the credits used and not paid yet. */
  owed: number;
  /** Top-up: the packs bought by itself this month. */
  chargesThisMonth: number;
  topUpAvailable: boolean;
  /** The most purchases a month the platform lets anyone choose. */
  topUpMax: number;
  overageAvailable: boolean;
  /** The most credits the plan lends (`overage_max`). */
  overagePlanMax: number;
  /** The principal card that would pay; `chargeable` false when it cannot be charged by itself. */
  card: { brand: string | null; last4: string | null; chargeable: boolean } | null;
}

/** What the person chooses on the screen: `off` stops the AI when the credits run out. */
export type AutoPayChoice = "off" | AutoPayMode;

/** The form as typed: the numbers stay text until saved, so a half-typed one is never lost. */
export interface AutoPayDraft {
  mode: AutoPayChoice;
  packId: string;
  threshold: string;
  maxPerMonth: number;
  overageLimit: string;
}

/** What `PUT /me/credits/auto-pay` receives; `null` is `DELETE` (off). */
export type AutoPayBody =
  | { mode: "top_up"; pack_id: number; threshold: number; max_per_month: number }
  | { mode: "overage"; pack_id: number; overage_limit: number };

export type AutoPayField = "packId" | "threshold" | "maxPerMonth" | "overageLimit";

/** Why a field cannot be saved: empty, not a whole number above 0, or above the most allowed (`max`). */
export interface AutoPayIssue {
  field: AutoPayField;
  code: "required" | "whole" | "max";
  max?: number;
}

export type AutoPayCheck =
  { ok: true; body: AutoPayBody | null } | { ok: false; issues: AutoPayIssue[] };

/** The largest number the backend keeps (an INT). */
const COUNT_MAX = 2_147_483_647;

/** The most purchases a month offered when nothing was saved: a few, never more than the platform allows. */
const SUGGESTED_TIMES = 3;

/**
 * A count typed as text: digits, or digits grouped by three with the separator of any language ("1.500", "2,000").
 * `null` when empty, `undefined` when it is not a whole number above 0 ("1.5", "-3", "abc").
 */
export function readCount(text: string): number | null | undefined {
  const value = text.trim();
  if (value === "") return null;
  if (!/^(\d{1,10}|\d{1,3}([.,\s]\d{3})+)$/.test(value)) return undefined;
  const number = Number(value.replace(/[.,\s]/g, ""));
  return number >= 1 && number <= COUNT_MAX ? number : undefined;
}

/** The pack the automatic payment buys, or the first one on sale when none was chosen yet. */
export function packOf(packs: readonly PackView[], id: string | number | null): PackView | null {
  return packs.find((pack) => String(pack.id) === String(id)) ?? packs[0] ?? null;
}

/**
 * The form from what was saved. Nothing saved: the first pack, buying it when a tenth of its credits is left, at most
 * three times a month; for the overage, the credits of one pack within the most of the plan.
 */
export function autoPayDraftOf(view: AutoPayView, packs: readonly PackView[]): AutoPayDraft {
  const pack = packOf(packs, view.packId);
  const credits = pack?.credits ?? 0;
  const on = view.active && view.mode !== null;
  const suggestedLimit = Math.min(credits, view.overagePlanMax);
  return {
    mode: on && view.mode !== null ? view.mode : "off",
    packId: pack === null ? "" : String(pack.id),
    threshold:
      view.threshold > 0
        ? String(view.threshold)
        : credits > 0
          ? String(Math.max(1, Math.round(credits / 10)))
          : "",
    maxPerMonth:
      view.maxPerMonth > 0
        ? Math.min(view.maxPerMonth, Math.max(1, view.topUpMax))
        : Math.min(SUGGESTED_TIMES, Math.max(1, view.topUpMax)),
    overageLimit:
      view.overageLimit > 0
        ? String(view.overageLimit)
        : suggestedLimit > 0
          ? String(suggestedLimit)
          : "",
  };
}

/** The draft turned into what the backend receives, or what is wrong with it (all the fields at once). */
export function checkAutoPay(
  draft: AutoPayDraft,
  view: AutoPayView,
  packs: readonly PackView[],
): AutoPayCheck {
  if (draft.mode === "off") return { ok: true, body: null };
  const issues: AutoPayIssue[] = [];
  const pack = packs.find((item) => String(item.id) === draft.packId);
  if (pack === undefined) issues.push({ field: "packId", code: "required" });
  const count = (field: AutoPayField, text: string, max?: number): number | null => {
    const value = readCount(text);
    if (value === null) issues.push({ field, code: "required" });
    else if (value === undefined) issues.push({ field, code: "whole" });
    else if (max !== undefined && value > max) issues.push({ field, code: "max", max });
    else return value;
    return null;
  };
  if (draft.mode === "top_up") {
    const threshold = count("threshold", draft.threshold);
    const times = draft.maxPerMonth;
    if (!Number.isInteger(times) || times < 1 || times > view.topUpMax)
      issues.push({ field: "maxPerMonth", code: "max", max: view.topUpMax });
    if (issues.length > 0 || pack === undefined || threshold === null) return { ok: false, issues };
    return {
      ok: true,
      body: { mode: "top_up", pack_id: pack.id, threshold, max_per_month: times },
    };
  }
  const limit = count("overageLimit", draft.overageLimit, view.overagePlanMax);
  if (issues.length > 0 || pack === undefined || limit === null) return { ok: false, issues };
  return { ok: true, body: { mode: "overage", pack_id: pack.id, overage_limit: limit } };
}

/** The most the top-up may charge in a month, in the minor units of the money of the pack. */
export function monthlyMost(pack: PackView, times: number): number {
  return pack.price * times;
}

/** What `credits` of overage cost at the price per credit of the pack, in minor units: rounded up, never less than the charge. */
export function overageCost(pack: PackView, credits: number): number {
  return pack.credits <= 0 ? 0 : Math.ceil((pack.price * credits) / pack.credits);
}

/** Whether the form says something other than what was saved (Save stays off until it does). */
export function autoPayChanged(draft: AutoPayDraft, saved: AutoPayDraft): boolean {
  if (draft.mode !== saved.mode) return true;
  if (draft.mode === "off") return false;
  if (draft.packId !== saved.packId) return true;
  return draft.mode === "top_up"
    ? draft.threshold.trim() !== saved.threshold || draft.maxPerMonth !== saved.maxPerMonth
    : draft.overageLimit.trim() !== saved.overageLimit;
}
