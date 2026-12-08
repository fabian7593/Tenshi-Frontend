"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { CreditsState } from "../state";

/**
 * Runs an action of the credits screens: the toast on success and a new read of the page; a failure comes back as codes and
 * is written with the texts of the web (never the `info` of the backend).
 */
export function useCreditsAction() {
  const router = useRouter();
  const errors = useErrorText();
  const [pending, startTransition] = useTransition();
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const run = (
    action: () => Promise<CreditsState>,
    done: string,
    after?: (state: CreditsState) => void,
  ): void => {
    setFailure(undefined);
    startTransition(async () => {
      let result: CreditsState;
      try {
        result = await action();
      } catch {
        result = { view: { kind: "unavailable" } };
      }
      if (result.ok === true) {
        if (done !== "") toast({ title: done, tone: "success" });
        after?.(result);
        router.refresh();
      } else {
        setFailure(errors.text(result.view));
      }
    });
  };
  return {
    run,
    pending,
    failure,
    clear: () => {
      setFailure(undefined);
    },
  };
}
