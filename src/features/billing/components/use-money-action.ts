"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";

/**
 * Runs an action of the platform that changes money or a coupon: while it runs the buttons wait, a success reads the
 * page again (the amounts and states shown are always the backend's) and a failure is written in the words of the web.
 * `onDone` gets the answer first (to say what happened and to close the dialog).
 */
export function useMoneyAction<R extends { ok?: true; view?: ErrorView }>(
  onDone: (result: R) => void,
) {
  const router = useRouter();
  const errors = useErrorText();
  const [pending, startTransition] = useTransition();
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const run = (action: () => Promise<R>): void => {
    setFailure(undefined);
    startTransition(async () => {
      let result: R;
      try {
        result = await action();
      } catch {
        setFailure(errors.text({ kind: "unavailable" }));
        return;
      }
      if (result.ok === true) {
        onDone(result);
        router.refresh();
      } else setFailure(errors.text(result.view));
    });
  };
  return { run, pending, failure };
}
