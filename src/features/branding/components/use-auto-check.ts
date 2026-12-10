"use client";

import { useEffect, useEffectEvent } from "react";
import { AUTO_CHECK_MS, AUTO_CHECKS } from "../domain-rules";

/**
 * Runs the check by itself while the page is open: every 30 seconds, for a few minutes. A hidden tab asks nothing, and
 * its turns do not count: the checks go on when the person comes back.
 */
export function useAutoCheck(active: boolean, check: () => void): void {
  const run = useEffectEvent(check);
  useEffect(() => {
    if (!active) return;
    let left = AUTO_CHECKS;
    const timer = setInterval(() => {
      if (document.hidden) return;
      left -= 1;
      if (left <= 0) clearInterval(timer);
      run();
    }, AUTO_CHECK_MS);
    return () => {
      clearInterval(timer);
    };
  }, [active]);
}
