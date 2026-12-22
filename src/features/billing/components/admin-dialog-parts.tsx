"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { Field, Input, Select, toast } from "@/components/ui";
import type { ApiIssue } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { giftSeatsOf, type SubscriptionRow, type Target } from "../admin-rules";
import { MAX_SEATS } from "../seat-rules";
import type { SubscriptionState } from "../state";
import { useFieldHelp } from "./use-field-help";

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

/** "People": how many fit with the gift. It is optional, and its hint says what happens when it is empty. */
export function GiftSeats({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const t = useTranslations("billing.gift.people");
  const help = useFieldHelp("admin");
  const format = useFormatter();
  const invalid = giftSeatsOf(value) === "invalid";
  return (
    <Field
      label={t("label")}
      {...help("people", t("label"))}
      hint={t("hint")}
      error={invalid ? t("invalid", { max: format.number(MAX_SEATS) }) : undefined}
    >
      {(control) => (
        <Input
          {...control}
          inputMode="numeric"
          className="max-w-40"
          autoComplete="off"
          value={value}
          invalid={invalid}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      )}
    </Field>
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
  const help = useFieldHelp("admin");
  return (
    <Field label={label} {...help("plan", label)}>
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
