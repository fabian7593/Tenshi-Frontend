"use client";

import Link from "@/components/ui/link";
import { useFormatter, useTranslations } from "next-intl";
import { cn } from "@/components/ui";

/** Under this share the line turns into a warning. */
const LOW = 0.1;

/** The share of the credits that is left, from 0 to 1 (`null`: there is nothing to compare with). */
export function shareLeft(available: number, total: number | null): number | null {
  if (total === null || total <= 0) return null;
  const share = Math.min(1, Math.max(0, available / total));
  // Whole percents, never rounded up to "100 %" when some were spent, nor down to "0 %" while some are left
  if (share === 0 || share === 1) return share;
  // Integer math: 29 / 100 * 100 is 28.999… in floating point
  return Math.min(99, Math.max(1, Math.floor((available * 100) / total))) / 100;
}

/**
 * How much AI is left: the credits and what percent they are of the ones of this period and the packs (3.1.27). It is
 * under the box from a new chat on, and opens the page of the credits.
 */
export function CreditsLeft({ available, total }: { available: number; total: number | null }) {
  const t = useTranslations("ai.chat");
  const format = useFormatter();
  const share = shareLeft(available, total);
  return (
    <p className="m-0 text-end text-xs">
      <Link
        href="/credits"
        title={share === null ? undefined : t("availableHint")}
        className={cn(
          "hover:underline",
          share !== null && share < LOW ? "font-medium text-warning" : "text-muted",
        )}
        data-testid="chat-available"
      >
        {share === null
          ? t("available", { count: available })
          : t("availableOf", {
              count: available,
              percent: format.number(share, { style: "percent" }),
            })}
      </Link>
    </p>
  );
}

/** 3.2.4: under the box, the line of ChatGPT, Claude and Gemini (the AI can be wrong) and the credits left. */
export function UnderTheBox({
  available,
  total,
}: {
  available: number | null;
  total: number | null;
}) {
  const t = useTranslations("ai.chat");
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <p className="m-0 text-xs text-muted" data-testid="chat-may-be-wrong">
        {t("mayBeWrong")}
      </p>
      {available === null ? null : <CreditsLeft available={available} total={total} />}
    </div>
  );
}
