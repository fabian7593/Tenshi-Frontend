"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import type { ListState } from "../rules";

/** An action of the lists that never throws: a call that did not arrive is a failure like the others. */
export async function answerOf(action: () => Promise<ListState>): Promise<ListState> {
  try {
    return await action();
  } catch {
    return { view: { kind: "unavailable" } };
  }
}

/** Runs one change of a list: a notice when it is done and a new read of the page; a failure stays as codes, for the form. */
export function useListAction() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [failure, setFailure] = useState<ErrorView | undefined>(undefined);
  const run = (action: () => Promise<ListState>, done: string, after: () => void): void => {
    setFailure(undefined);
    startTransition(async () => {
      const result = await answerOf(action);
      if (result.ok !== true) {
        setFailure(result.view);
        return;
      }
      toast({ tone: "success", title: done });
      after();
      router.refresh();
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
