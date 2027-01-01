"use client";

import { MailCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { useActionState, useState, type SyntheticEvent } from "react";
import {
  Button,
  EmptyState,
  Field,
  InlineAlert,
  Input,
  PasswordChecklist,
  PasswordInput,
  useRuleMessages,
} from "@/components/ui";
import { ConsentBoxes, NewsBox, type LegalKind, type LegalLink } from "@/features/legal";
import type { OAuthErrorCode } from "@/lib/config/oauth";
import { intentQuery, type PlanIntent } from "@/lib/session/plan-intent";
import { registerAction } from "../actions/register";
import { OAuthButtons } from "./oauth-buttons";
import { DEFAULT_PASSWORD_POLICY, type PasswordPolicy } from "@/lib/validation";
import { registerSchemaFor, type AuthFormState } from "../schemas";
import { useHelp } from "@/lib/i18n/use-help";
import { AuthTitle } from "./auth-title";
import { ResendConfirmation } from "./resend-confirmation";
import { useClientValidation } from "./use-client-validation";

/** The plan chosen on the price page: it rides along in hidden fields and in the way to sign in. */
export type RegisterChoice = PlanIntent & { name: string };

/** Register: name, email and a password with a checklist that ticks itself. Ends with "check your email". */
export function RegisterForm({
  policy,
  providers = [],
  oauthError,
  choice = null,
  consents = [],
  legalLinks = null,
  askNews = false,
}: {
  choice?: RegisterChoice | null;
  /** The consents the backend asks at sign-up (`required_consents`); none = the plain form. */
  consents?: readonly { type: string }[];
  /** Where the terms and the privacy text live (the pages of the web or the project's own links). */
  legalLinks?: Record<LegalKind, LegalLink> | null;
  /** The application asks who wants its news (`newsletter` of the capabilities): one more box, never needed. */
  askNews?: boolean;
  policy?: PasswordPolicy;
  /** Login providers the backend offers: the same buttons as the sign-in page, with the "or". */
  providers?: readonly string[];
  /** A social sign-in that started here failed: the code of the closed list. */
  oauthError?: OAuthErrorCode | "generic";
}) {
  const t = useTranslations("auth");
  const help = useHelp("auth.help");
  const [state, action, pending] = useActionState<AuthFormState, FormData>(registerAction, {});
  const [password, setPassword] = useState("");
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  // Kept here: the fields start again when the server refuses the form, and the answer must not be lost
  const [news, setNews] = useState(false);
  const [triedWithout, setTriedWithout] = useState(false);
  const ruleText = useRuleMessages();
  const { errors, onSubmit: validate } = useClientValidation(
    registerSchemaFor(policy ?? DEFAULT_PASSWORD_POLICY),
  );
  const allTicked = consents.every(({ type }) => ticked[type] === true);
  // A form without every box ticked is not sent: the boxes show what is missing (the backend refuses it anyway)
  const onSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    if (!allTicked) setTriedWithout(true);
    validate(event);
    if (!allTicked) event.preventDefault();
  };

  if (state.done === true) {
    return (
      <div className="mx-auto flex w-full max-w-[400px] flex-col gap-5">
        <EmptyState
          heading="h1"
          icon={MailCheck}
          title={t("register.doneTitle")}
          description={t("register.doneBody", { email: state.values?.email ?? "" })}
          action={
            <div className="flex flex-col items-stretch gap-3">
              <ResendConfirmation email={state.values?.email ?? ""} />
              <Button asChild variant="secondary">
                <Link href={`/sign-in${intentQuery(choice)}`}>{t("register.toSignIn")}</Link>
              </Button>
            </div>
          }
        />
      </div>
    );
  }
  const fieldError = (name: string) => {
    const code = errors[name] ?? state.fields?.[name];
    if (code === undefined) return undefined;
    return name === "password" && state.passwordRules !== undefined && errors[name] === undefined
      ? ruleText(state.passwordRules)
      : t(`fields.${code}`);
  };
  const values = state.values ?? {};
  return (
    <form
      action={action}
      key={JSON.stringify(values)}
      onSubmit={onSubmit}
      noValidate
      className="mx-auto flex w-full max-w-[400px] flex-col gap-5"
    >
      <AuthTitle title={t("register.title")} subtitle={t("register.subtitle")} />
      {choice === null ? null : (
        <>
          <input type="hidden" name="plan" value={choice.plan} />
          {choice.price === null ? null : <input type="hidden" name="price" value={choice.price} />}
          {choice.seats === undefined ? null : (
            <input type="hidden" name="seats" value={choice.seats} />
          )}
          <InlineAlert tone="info">{t("register.plan", { name: choice.name })}</InlineAlert>
        </>
      )}
      {state.error !== undefined ? (
        <InlineAlert tone="danger">{t(`errors.${state.error}`)}</InlineAlert>
      ) : oauthError !== undefined ? (
        <InlineAlert tone="danger">{t(`oauthErrors.${oauthError}`)}</InlineAlert>
      ) : null}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t("register.firstName")} error={fieldError("firstName")}>
          {(control) => (
            <Input
              {...control}
              name="firstName"
              autoComplete="given-name"
              defaultValue={values.firstName}
            />
          )}
        </Field>
        <Field label={t("register.lastName")} error={fieldError("lastName")}>
          {(control) => (
            <Input
              {...control}
              name="lastName"
              autoComplete="family-name"
              defaultValue={values.lastName}
            />
          )}
        </Field>
      </div>
      <Field
        label={t("signIn.email")}
        {...help("email", t("signIn.email"))}
        error={fieldError("email")}
      >
        {(control) => (
          <Input
            {...control}
            name="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            defaultValue={values.email}
            placeholder={t("signIn.emailPlaceholder")}
          />
        )}
      </Field>
      <Field
        label={t("signIn.password")}
        {...help("password", t("signIn.password"))}
        error={fieldError("password")}
      >
        {(control) => (
          <PasswordInput
            {...control}
            name="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
            }}
          />
        )}
      </Field>
      <PasswordChecklist password={password} policy={policy} />
      {consents.length > 0 && legalLinks !== null ? (
        <ConsentBoxes
          consents={consents}
          links={legalLinks}
          value={ticked}
          showErrors={
            triedWithout ||
            consents.some(({ type }) => state.fields?.[`consent_${type}`] !== undefined)
          }
          onChange={(type, accepted) => {
            setTicked((current) => ({ ...current, [type]: accepted }));
          }}
        />
      ) : null}
      {askNews ? <NewsBox checked={news} onChange={setNews} /> : null}
      <Button type="submit" variant="primary" size="lg" loading={pending} className="w-full">
        {t("register.submit")}
      </Button>
      <OAuthButtons providers={providers} returnTo="/register" plan={choice} />
      <p className="text-center text-sm text-muted">
        {t("register.haveAccount")}{" "}
        <Link href={`/sign-in${intentQuery(choice)}`} className="underline underline-offset-4">
          {t("signIn.submit")}
        </Link>
      </p>
    </form>
  );
}
