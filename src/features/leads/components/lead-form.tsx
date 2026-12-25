"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId, useState, type ReactNode, type SyntheticEvent } from "react";
import { Button, cn, Field, InlineAlert, Input, Textarea, WholePageLink } from "@/components/ui";
import type { FieldControlProps } from "@/components/ui";
import { useHelp } from "@/lib/i18n/use-help";
import { fieldErrorsOf, type FieldErrors } from "@/lib/validation";
import { sendLeadAction } from "../actions/send";
import {
  LEAD_FIELDS,
  leadFormSchema,
  type LeadField,
  type LeadFormState,
  type LeadKind,
} from "../schemas";

export interface LeadFormProps {
  kind: LeadKind;
  /** `line`: only the email with the button at its side (the waiting list). `panel`: one field under the other. */
  layout: "line" | "panel";
  submitLabel: string;
  /** Accessible name of the form. */
  label: string;
  /** Where the privacy page is, for the line that says what the email is for. */
  privacy: { href: string; external: boolean };
  className?: string;
}

const AUTOCOMPLETE = { email: "email", name: "name", company: "organization" } as const;

/**
 * The form of the landing. It works without JavaScript (a Server Action and native fields); with it, the errors appear
 * before anything is sent. When it is sent, a thank-you takes its place.
 */
export function LeadForm({ kind, layout, submitLabel, label, privacy, className }: LeadFormProps) {
  const t = useTranslations("leads.form");
  const [state, action, pending] = useActionState<LeadFormState, FormData>(sendLeadAction, {});
  const [own, setOwn] = useState<FieldErrors>({});
  const help = useHelp("leads.form.help");
  const trap = useId();

  const check = (event: SyntheticEvent<HTMLFormElement>) => {
    const parsed = leadFormSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (parsed.success) {
      setOwn({});
      return;
    }
    event.preventDefault();
    const errors = fieldErrorsOf(parsed.error);
    setOwn(errors);
    const first = LEAD_FIELDS.find((name) => errors[name] !== undefined);
    if (first !== undefined)
      event.currentTarget.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  };

  if (state.done === true)
    return (
      <div role="status" className={cn("lp-thanks flex flex-col gap-2", className)}>
        <p className="lp-thanks-title m-0 font-display font-semibold">{t(`done.${kind}.title`)}</p>
        <p className="m-0 break-words">
          {t(`done.${kind}.body`, { email: state.values?.email ?? "" })}
        </p>
      </div>
    );

  const errorOf = (name: LeadField): string | undefined => {
    const code = own[name] ?? state.fields?.[name];
    return code === undefined || !t.has(`fields.${code}`) ? undefined : t(`fields.${code}`);
  };
  const field = (
    name: LeadField,
    control: (props: FieldControlProps) => ReactNode,
    options: { required?: boolean; help?: boolean } = {},
  ) => (
    <Field
      key={name}
      label={t(`labels.${name}`)}
      error={errorOf(name)}
      required={options.required}
      {...(options.help === true ? help(name, t(`labels.${name}`)) : {})}
      className="min-w-0 flex-1"
    >
      {control}
    </Field>
  );
  const input = (name: "email" | "name" | "company", props: FieldControlProps) => (
    <Input
      {...props}
      name={name}
      type={name === "email" ? "email" : "text"}
      autoComplete={AUTOCOMPLETE[name]}
      {...(name === "email"
        ? { autoCapitalize: "none", spellCheck: false, inputMode: "email" }
        : {})}
      defaultValue={state.values?.[name]}
      className="h-12"
    />
  );
  const submit = (
    <Button type="submit" variant="primary" size="lg" loading={pending} className="lp-submit">
      {submitLabel}
    </Button>
  );

  return (
    <form
      action={action}
      onSubmit={check}
      noValidate
      aria-label={label}
      className={cn("lp-form relative flex flex-col gap-5", className)}
    >
      <input type="hidden" name="kind" value={kind} />
      {/* People never see this field nor reach it with the keyboard: only a robot writes in it */}
      <div aria-hidden="true" className="lp-trap">
        <label htmlFor={trap}>Website</label>
        <input id={trap} name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      {state.error === undefined ? null : (
        <InlineAlert tone="danger">{t(`errors.${state.error}`)}</InlineAlert>
      )}
      {layout === "line" ? (
        <div className="lp-line">
          {field("email", (props) => input("email", props))}
          {submit}
        </div>
      ) : (
        <>
          {field("email", (props) => input("email", props), { required: true, help: true })}
          {field("name", (props) => input("name", props), { required: true, help: true })}
          {field("company", (props) => input("company", props), { help: true })}
          {field(
            "message",
            (props) => (
              <Textarea {...props} name="message" rows={4} defaultValue={state.values?.message} />
            ),
            { help: true },
          )}
          <div>{submit}</div>
        </>
      )}
      <p className="lp-purpose m-0 text-[13px]">
        {t.rich(`purpose.${kind}`, {
          privacy: (chunks) => (
            <WholePageLink
              href={privacy.href}
              className="underline underline-offset-4"
              {...(privacy.external ? { target: "_blank", rel: "noreferrer" } : {})}
            >
              {chunks}
            </WholePageLink>
          ),
        })}
      </p>
    </form>
  );
}
