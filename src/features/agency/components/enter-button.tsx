"use client";

import { LogIn } from "lucide-react";
import { useTransition } from "react";
import { Button, toast } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { enterClientAction } from "../actions/clients";

/** Enters one client space. The backend answers `not_member` when the person is no longer assigned and the text says it. */
export function EnterButton({ clientId, label }: { clientId: string; label: string }) {
  const errors = useErrorText();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      variant="primary"
      loading={pending}
      data-testid="enter-client"
      onClick={() => {
        startTransition(async () => {
          const result = await enterClientAction(clientId);
          if (result.view !== undefined) toast({ title: errors.text(result.view), tone: "danger" });
        });
      }}
    >
      <LogIn aria-hidden="true" />
      {label}
    </Button>
  );
}
