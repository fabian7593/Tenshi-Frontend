"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, CountrySelect, Field, Input, InlineAlert, toast } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { saveBillingDetailsAction } from "../actions/billing-details";
import {
  BILLING_FIELDS,
  BILLING_LIMITS,
  billingProblemsOf,
  type BillingDetailsValues,
  type BillingField,
} from "../billing-details-rules";
import { useFieldHelp } from "./use-field-help";

const AUTOCOMPLETE: Readonly<Record<BillingField, string>> = {
  legal_name: "organization",
  tax_id: "off",
  address_line1: "address-line1",
  address_line2: "address-line2",
  city: "address-level2",
  state: "address-level1",
  postal_code: "postal-code",
  country: "country",
  email: "email",
};

/**
 * The name, tax id, address and email the NEXT receipts carry. Each field has its limit; the country is chosen by its
 * name (its code of two letters is what is kept) and the email is an address. An empty field clears it. A receipt already issued never changes.
 */
export function BillingDetailsForm({
  initial,
  canManage,
}: {
  initial: BillingDetailsValues;
  canManage: boolean;
}) {
  const t = useTranslations("billing.details");
  const help = useFieldHelp("details");
  const errors = useErrorText();
  const router = useRouter();
  const [values, setValues] = useState<BillingDetailsValues>(initial);
  const [issues, setIssues] = useState<Partial<Record<BillingField, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const textOf = (field: BillingField, code: string) =>
    t.has(`problem.${code}`)
      ? t(`problem.${code}`, { max: BILLING_LIMITS[field] })
      : t("problem.format");

  const save = () => {
    if (pending) return;
    setFailure(null);
    const local = billingProblemsOf(values);
    if (local.length > 0) {
      setIssues(
        Object.fromEntries(local.map((issue) => [issue.field, textOf(issue.field, issue.code)])),
      );
      return;
    }
    setIssues({});
    startTransition(async () => {
      let answer: Awaited<ReturnType<typeof saveBillingDetailsAction>>;
      try {
        answer = await saveBillingDetailsAction({ ...values });
      } catch {
        setFailure(t("problem.unavailable"));
        return;
      }
      if (answer.ok === true) {
        if (answer.values !== undefined) setValues(answer.values);
        toast({ title: t("saved"), tone: "success" });
        router.refresh();
        return;
      }
      const view = answer.view;
      const fields = new Map<BillingField, string>();
      for (const issue of view?.issues ?? []) {
        const field = BILLING_FIELDS.find((name) => name === issue.field);
        if (field !== undefined) fields.set(field, textOf(field, issue.code));
      }
      setIssues(Object.fromEntries(fields));
      if (fields.size === 0 && view !== undefined) setFailure(errors.text(view));
    });
  };

  const field = (name: BillingField, wide = false) => (
    <Field
      key={name}
      label={t(`fields.${name}`)}
      {...help(name, t(`fields.${name}`))}
      hint={t.has(`hints.${name}`) ? t(`hints.${name}`) : undefined}
      error={issues[name]}
      className={wide ? "sm:col-span-2" : undefined}
    >
      {(control) =>
        name === "country" ? (
          <CountrySelect
            {...control}
            label={t("fields.country")}
            value={values.country}
            emptyLabel={t("noCountry")}
            searchPlaceholder={t("countrySearch")}
            emptyText={t("countryNone")}
            disabled={pending || !canManage}
            onValueChange={(value) => {
              setValues({ ...values, country: value });
              setIssues({ ...issues, country: undefined });
            }}
          />
        ) : (
          <Input
            {...control}
            value={values[name]}
            onChange={(event) => {
              setValues({
                ...values,
                [name]: event.target.value,
              });
              setIssues({ ...issues, [name]: undefined });
            }}
            maxLength={BILLING_LIMITS[name]}
            autoComplete={AUTOCOMPLETE[name]}
            type={name === "email" ? "email" : "text"}
            inputMode={name === "email" ? "email" : undefined}
            disabled={pending || !canManage}
            data-testid={`details-${name}`}
          />
        )
      }
    </Field>
  );

  return (
    <form
      className="flex max-w-3xl flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
      noValidate
      data-testid="billing-details-form"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {field("legal_name", true)}
        {field("tax_id")}
        {field("email")}
        {field("address_line1", true)}
        {field("address_line2", true)}
        {field("city")}
        {field("state")}
        {field("postal_code")}
        {field("country")}
      </div>
      {failure === null ? null : (
        <InlineAlert tone="danger">
          <p className="m-0" role="alert" data-testid="details-error">
            {failure}
          </p>
        </InlineAlert>
      )}
      {canManage ? (
        <div className="flex flex-col items-start gap-2">
          <Button type="submit" variant="primary" loading={pending} data-testid="details-save">
            {t("save")}
          </Button>
          <p className="m-0 text-[13px] text-muted">{t("note")}</p>
        </div>
      ) : (
        <p className="m-0 text-sm text-muted" data-testid="details-read-only">
          {t("readOnly")}
        </p>
      )}
    </form>
  );
}
