"use client";

import { LogIn } from "lucide-react";
import { useTransition } from "react";
import { Button, toast, type ButtonProps } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { enterClientAction } from "../actions/clients";

/** Enters one client space. The backend answers `not_member` when the person is no longer assigned and the text says it. */
export function EnterButton({
  clientId,
  label,
  to,
  variant = "primary",
}: {
  clientId: string;
  label: string;
  /** Where the space opens: its home page, or its invitations when the next step is inviting somebody. */
  to?: "home" | "invitations";
  variant?: ButtonProps["variant"];
}) {
  const errors = useErrorText();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      variant={variant}
      loading={pending}
      data-testid="enter-client"
      onClick={() => {
        startTransition(async () => {
          const result = await enterClientAction(clientId, to);
          if (result.view !== undefined) toast({ title: errors.text(result.view), tone: "danger" });
        });
      }}
    >
      <LogIn aria-hidden="true" />
      {label}
    </Button>
  );
}
