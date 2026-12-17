"use client";

import { UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { useId, type ReactNode } from "react";
import { Button, Card, InlineAlert } from "@/components/ui";
import { seatBar, seatLevel, type SeatUsage } from "../seat-meter";

/** How the bar is painted for each level (design tokens only). */
const TONE: Record<string, string> = {
  ok: "var(--accent)",
  last: "var(--warning)",
  full: "var(--danger)",
};

/**
 * The seats of the company beside the "Invite" button (the approved sketch): "8 of 10 seats", what they are made of
 * (members and invitations waiting), the bar, and the button. With the last seat taken the button is off and says why;
 * a plan without a cap says so and the bar is not drawn. The numbers come from the backend (`/me/usage`); with none
 * (seats off) only the button stays. `invite` is where "Invite" leads (`null`: the person cannot invite). A full plan that is
 * paid per person says how to go on instead, with no "Invite" until then: `offer`, "Buy 1 more seat" with its price.
 */
export function SeatsCard({
  usage,
  members,
  invited,
  invite,
  offer = null,
}: {
  /** What billing draws when no seat is left in a plan paid per person. */
  offer?: ReactNode;
  usage: SeatUsage | null;
  /** Active members, from the member list; `null` when the person cannot read it. */
  members: number | null;
  /** Invitations waiting, from the invitation list; `null` when the person cannot read it. */
  invited: number | null;
  invite: string | null;
}) {
  const t = useTranslations("organizations.seats");
  const reasonId = useId();
  const level = seatLevel(usage);
  const full = level === "full";
  const bar = usage === null ? null : seatBar(usage, invited);
  const button =
    invite === null || (full && offer !== null) ? null : full ? (
      <Button variant="primary" disabled aria-describedby={reasonId} className="shrink-0">
        <UserPlus aria-hidden="true" />
        {t("invite")}
      </Button>
    ) : (
      <Button asChild variant="primary" className="shrink-0">
        <Link href={invite}>
          <UserPlus aria-hidden="true" />
          {t("invite")}
        </Link>
      </Button>
    );
  if (usage === null) {
    return button === null ? null : <div className="flex justify-end">{button}</div>;
  }
  const split = members !== null && invited !== null ? t("split", { members, invited }) : null;
  return (
    <div className="flex flex-col gap-3" data-testid="seats">
      {full ? (
        <div id={reasonId}>
          {offer ?? (
            <InlineAlert tone="danger">
              <strong>{t("fullTitle")}</strong> {t("fullBody", { limit: usage.limit ?? 0 })}
            </InlineAlert>
          )}
        </div>
      ) : level === "last" && usage.perSeat !== true ? (
        <InlineAlert tone="warning">{t("lastBody")}</InlineAlert>
      ) : null}
      <Card className="flex flex-wrap items-center gap-x-5 gap-y-3 p-4">
        <div className="flex min-w-[220px] flex-1 flex-col gap-2">
          {usage.limit === null ? (
            <>
              <b className="text-[15px]">{t("noLimitTitle", { used: usage.used })}</b>
              <span className="text-[13px] text-muted">{split ?? t("noLimitBody")}</span>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <b className="text-[15px]">
                  {t("usedOf", { used: usage.used, limit: usage.limit })}
                </b>
                {split === null ? null : <span className="text-[13px] text-muted">{split}</span>}
              </div>
              {bar === null ? null : (
                <div
                  role="progressbar"
                  aria-label={t("barLabel")}
                  aria-valuemin={0}
                  aria-valuemax={usage.limit}
                  aria-valuenow={Math.min(usage.used, usage.limit)}
                  className="flex h-2 w-full overflow-hidden rounded-full bg-surface-2"
                  style={{ ["--m" as string]: TONE[level] ?? TONE.ok }}
                >
                  <span
                    className="h-full bg-[var(--m)]"
                    style={{ width: `${String(bar.members)}%` }}
                  />
                  <span
                    className="h-full"
                    style={{
                      width: `${String(bar.invited)}%`,
                      background:
                        "repeating-linear-gradient(135deg, var(--m) 0 4px, transparent 4px 7px)",
                    }}
                  />
                </div>
              )}
            </>
          )}
        </div>
        {button}
      </Card>
    </div>
  );
}
