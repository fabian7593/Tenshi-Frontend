"use client";

import { useRouter } from "next/navigation";
import { useTransition, useState } from "react";
import { toast } from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import type { Answer } from "../actions/prompts";
import { settled } from "../settled";

/**
 * One change of who answers: it waits for the server, keeps the window open with what went wrong when it says no, and
 * reads the page again when it was done.
 */
export function useDecision(onDone: () => void) {
  const router = useRouter();
  const [failure, setFailure] = useState<ErrorView | null>(null);
  const [pending, start] = useTransition();
  return {
    pending,
    failure,
    forget: () => {
      setFailure(null);
    },
    run: (work: () => Promise<Answer>, done: string) => {
      setFailure(null);
      start(async () => {
        const result = await settled(work());
        if (result.ok !== true) {
          setFailure(result.view);
          // Somebody else changed it: the page behind shows how it is now
          if (result.view.reason === "prompt_changed") router.refresh();
          return;
        }
        toast({ tone: "success", title: done });
        onDone();
        router.refresh();
      });
    },
  };
}
