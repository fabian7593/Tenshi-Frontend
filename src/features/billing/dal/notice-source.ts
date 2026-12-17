import "server-only";
import type { SessionData } from "@/lib/session/payload";
import { rejectionOf } from "../payment-list-rules";
import type { SubscriptionView } from "../subscription-rules";
import { listMyPayments } from "./payments";
import { getMySubscription } from "./subscription";

/**
 * What the notices of the app read from billing: my subscription (`GET /me/subscription`) and my latest payments
 * (`GET /me/payments`). Each source fails alone: a notice never blocks a page, so an error is `null` / empty.
 */
export interface BillingNoticeSource {
  subscription: SubscriptionView | null;
  payments: {
    id: number;
    flow: string | null;
    status: string;
    failureReason: string | null;
    createdAt: string | null;
    organizationId: string | null;
  }[];
}

export async function loadBillingNoticeSource(
  session: SessionData,
  options: { payments: boolean },
): Promise<BillingNoticeSource> {
  const [mine, payments] = await Promise.all([
    getMySubscription(session),
    options.payments
      ? listMyPayments(session, { sort: "created_date", order: "desc", size: 10 })
      : Promise.resolve(null),
  ]);
  return {
    subscription: mine.ok ? mine.value.subscription : null,
    payments:
      payments !== null && payments.ok
        ? payments.value.rows.map((row) => ({
            id: row.id,
            organizationId: row.organizationId ?? null,
            flow: row.flow,
            status: row.status,
            // `rejected` stays readable by the rules of the notices; the note a person wrote is never copied
            failureReason: rejectionOf(row.failureReason).rejected ? "rejected" : row.failureReason,
            createdAt: row.createdAt,
          }))
        : [],
  };
}
