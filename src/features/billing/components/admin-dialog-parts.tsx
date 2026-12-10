"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { Field, Select, toast } from "@/components/ui";
import type { ApiIssue } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { SubscriptionRow, Target } from "../admin-rules";
import type { SubscriptionState } from "../state";

export interface PlanChoice {
  code: string;
  name: string;
}

/** Which dialog is open: a change of one subscription, or the gift of a plan (for a fixed target, or to search one). */
export type AdminDialog =
  | { kind: "give"; target: Target | null }
  | { kind: "change" | "extend" | "cancel" | "end"; row: SubscriptionRow };

/** Who a subscription belongs to, in words: the company, else its owner. */
export const whoOf = (row: SubscriptionRow): string =>
  row.organizationName ?? row.ownerName ?? row.ownerEmail ?? row.planName;

/**
 * Runs an action of the platform: toast and a new read on success, the text of the web on failure. `issues` are the
 * fields the backend refused, for a dialog that says it next to the field.
 */
export function useAdminAction(done: string, close: () => void) {
  const router = useRouter();
  const errors = useErrorText();
  const [pending, startTransition] = useTransition();
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const [issues, setIssues] = useState<readonly ApiIssue[]>([]);
  const run = (action: () => Promise<SubscriptionState>): void => {
    setFailure(undefined);
    setIssues([]);
    startTransition(async () => {
      const result = await action();
      if (result.ok === true) {
        toast({ title: done, tone: "success" });
        close();
        router.refresh();
      } else {
        setFailure(errors.text(result.view));
        setIssues(result.view?.issues ?? []);
      }
    });
  };
  return { run, pending, failure, issues };
}

export function Failure({ text }: { text: string | undefined }): ReactNode {
  return text === undefined ? null : (
    <p role="alert" className="m-0 text-[13px] font-medium text-danger">
      {text}
    </p>
  );
}

export function PlanSelect({
  plans,
  value,
  onChange,
  label,
  placeholder,
}: {
  plans: readonly PlanChoice[];
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
}) {
  return (
    <Field label={label}>
      {(control) => (
        <Select
          id={control.id}
          label={label}
          value={value}
          placeholder={placeholder}
          onValueChange={onChange}
          options={plans.map((plan) => ({ value: plan.code, label: plan.name }))}
        />
      )}
    </Field>
  );
}
