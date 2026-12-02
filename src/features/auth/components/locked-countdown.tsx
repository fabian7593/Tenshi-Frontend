"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { InlineAlert } from "@/components/ui";

/** "Account locked": with `Retry-After` it counts down; without it, a plain notice. */
export function LockedCountdown({ seconds }: { seconds?: number }) {
  const t = useTranslations("auth");
  const [left, setLeft] = useState(seconds ?? 0);
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => {
      setLeft((value) => value - 1);
    }, 1000);
    return () => {
      clearTimeout(timer);
    };
  }, [left]);
  const minutes = Math.floor(left / 60);
  const rest = String(left % 60).padStart(2, "0");
  return (
    <InlineAlert tone="danger">
      {seconds === undefined
        ? t("errors.accountLocked")
        : left > 0
          ? t("errors.accountLockedWait", { time: `${minutes}:${rest}` })
          : t("errors.accountLockedDone")}
    </InlineAlert>
  );
}
