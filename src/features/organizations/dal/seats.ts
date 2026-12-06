import "server-only";
import { z } from "zod";
import { envelope, tenshi } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import type { SeatUsage } from "../seat-meter";

const usageSchema = envelope(
  z.object({
    metrics: z.array(
      z.object({
        metric: z.string(),
        limit: z.number().nullable(),
        used: z.number(),
      }),
    ),
  }),
);

/**
 * The seats of the company: the metric `members` of `GET /me/usage` (the plan limit counts active members plus pending
 * invitations). `null` when the backend has no such metric (seats off, billing off or a failed call): the screen then
 * draws no meter and the backend still refuses an invitation past the limit with `402 seats_limit`.
 */
export async function loadSeats(session: SessionData): Promise<SeatUsage | null> {
  const result = await tenshi().request({
    path: "/me/usage",
    accessToken: session.at,
    schema: usageSchema,
  });
  if (!result.ok) return null;
  const metric = result.value.data.metrics.find((item) => item.metric === "members");
  return metric === undefined ? null : { used: metric.used, limit: metric.limit };
}
