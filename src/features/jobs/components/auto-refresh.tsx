"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const EVERY_MS = 5000;

/** While a task is waiting or working, the page asks the server again every few seconds (nothing to click). */
export function AutoRefresh({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      router.refresh();
    }, EVERY_MS);
    return () => {
      clearInterval(timer);
    };
  }, [active, router]);
  return null;
}
