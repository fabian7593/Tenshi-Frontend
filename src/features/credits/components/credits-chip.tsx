"use client";

import { Coins } from "lucide-react";
import Link from "@/components/ui/link";
import { usePathname } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { CREDITS_CHANGED } from "@/lib/credits-changed";
import { loadChipAction } from "../actions/wallet";

const REFRESH_MS = 60_000;

/**
 * The balance chip of the top bar: the available credits, a link to the wallet. The server decides if it exists: with the
 * module off, no company entered or no right to read, the action answers `null` and nothing is drawn. It reads again when the
 * page changes, when the page says its credits changed (an answer of the AI) and every minute while the tab is visible; a
 * failed read keeps the last number.
 */
export function CreditsChip() {
  const t = useTranslations("credits.chip");
  const format = useFormatter();
  const pathname = usePathname();
  const [available, setAvailable] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      loadChipAction()
        .then((value) => {
          if (alive) setAvailable(value);
        })
        .catch(() => {
          // The chip is a hint: a failed refresh keeps the last number.
        });
    };
    const first = window.setTimeout(refresh, 0);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, REFRESH_MS);
    window.addEventListener(CREDITS_CHANGED, refresh);
    return () => {
      alive = false;
      window.clearTimeout(first);
      window.clearInterval(timer);
      window.removeEventListener(CREDITS_CHANGED, refresh);
    };
  }, [pathname]);

  if (available === null) return null;
  return (
    <Link
      href="/credits"
      title={t("title")}
      aria-label={t("label", { count: format.number(available) })}
      data-testid="credits-chip"
      className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-[13px] font-semibold text-text hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      <Coins aria-hidden="true" className="size-4 text-muted" />
      <span className="tabular-nums">{format.number(available)}</span>
    </Link>
  );
}
