import "server-only";
import { z } from "zod";
import { envelope, tenshi } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import type { SeatUsage } from "../seat-meter";

const usageSchema = envelope(
  z.object({
    seats: z
      .object({
        per_seat: z.boolean(),
        limit: z.number().nullable(),
        used: z.number(),
      })
      .nullish(),
  }),
);

/**
 * The seats of the company: `seats` of `GET /me/usage` (active members plus pending invitations, and how many the plan
 * holds: its limit of people, or the seats bought when it is paid per person). `null` when the backend has none (seats
 * off, billing off or a failed call): the screen then draws no meter and the backend still refuses an invitation past the
 * limit with `402 seats_limit`.
 */
export async function loadSeats(session: SessionData): Promise<SeatUsage | null> {
  const result = await tenshi().request({
    path: "/me/usage",
    accessToken: session.at,
    schema: usageSchema,
  });
  if (!result.ok) return null;
  const seats = result.value.data.seats ?? null;
  return seats === null ? null : { used: seats.used, limit: seats.limit, perSeat: seats.per_seat };
}
