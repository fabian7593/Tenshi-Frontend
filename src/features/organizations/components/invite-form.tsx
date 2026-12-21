"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Field,
  InlineAlert,
  Input,
  RadioGroup,
  Select,
  submitKeeping,
} from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { useFieldHelp } from "@/lib/i18n/use-field-help";
import { inviteAction } from "../actions/invitations";
import { INVITE_BY_EMAIL, INVITE_BY_LINK, type InviteDeliveryMode } from "../invitations-rules";
import type { RoleOption } from "../members-rules";
import type { MemberState } from "../schemas";
import { DeliveryNotice } from "./delivery-notice";
import { useSupportBlock } from "./support-mode";

/**
 * The card to invite a person: email, role and how (by email, or copy a link). The role list holds only the roles the
 * company can give and that are below the person. With no free seat the form is off and says why; if the last seat goes
 * while the form is open, the `402 seats_limit` of the backend shows the same text.
 *
 * Where a seat can be bought on the same screen (`waiting`) there is no form until there is a place. The card stays to say
 * what happened with the invitation that took the last seat: its link is shown only once.
 */
export function InviteForm({
  title,
  description,
  companyName,
  roles,
  disabledReason,
  waiting = false,
  testId,
}: {
  title: string;
  description?: string;
  /** The company the person will join: the help and the answer name it. */
  companyName: string;
  roles: readonly RoleOption[];
  /** Set when inviting is not possible now (no free seat): the form is off and this is the reason. */
  disabledReason?: string;
  /** No form now: the screen already says what to do to have a seat. */
  waiting?: boolean;
  testId?: string;
}) {
  const t = useTranslations("organizations.invitations.form");
  const errors = useErrorText();
  const help = useFieldHelp("organizations.help");
  const [state, formAction, pending] = useActionState<MemberState, FormData>(inviteAction, {});
  const [role, setRole] = useState(roles[roles.length - 1]?.code ?? "");
  const [mode, setMode] = useState<InviteDeliveryMode>(INVITE_BY_EMAIL);
  const formRef = useRef<HTMLFormElement>(null);
  // A support visit that only looks turns the form off too
  const supportBlock = useSupportBlock("organization.invite");
  const reason = disabledReason ?? supportBlock ?? undefined;
  const off = reason !== undefined || roles.length === 0;
  const issue = (field: string) => state.view?.issues?.find((item) => item.field === field);
  const emailIssue = issue("email");
  const roleIssue = issue("role_code");
  const notice =
    state.view !== undefined && emailIssue === undefined && roleIssue === undefined
      ? errors.text(state.view)
      : undefined;
  const delivery = state.delivery;
  useEffect(() => {
    // A new invitation was made: the form is ready for the next one
    if (delivery !== undefined) formRef.current?.reset();
  }, [delivery]);
  if (waiting && delivery === undefined) return null;
  const form = (
    <>
      {reason === undefined ? null : <InlineAlert tone="warning">{reason}</InlineAlert>}
      {roles.length === 0 ? <InlineAlert tone="info">{t("noRoles")}</InlineAlert> : null}
      {notice === undefined ? null : <InlineAlert tone="danger">{notice}</InlineAlert>}
      {delivery === undefined ? null : (
        <DeliveryNotice delivery={delivery} companyName={companyName} />
      )}
      <form
        ref={formRef}
        onSubmit={submitKeeping(formAction)}
        noValidate
        className="grid items-start gap-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]"
      >
        <Field
          label={t("email")}
          error={emailIssue === undefined ? undefined : errors.issueText(emailIssue, t("email"))}
          required
          {...help("inviteEmail", t("email"), { company: companyName })}
        >
          {(control) => (
            <Input
              {...control}
              name="email"
              type="email"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder={t("emailPlaceholder")}
              disabled={off}
            />
          )}
        </Field>
        <Field
          label={t("role")}
          error={roleIssue === undefined ? undefined : errors.issueText(roleIssue, t("role"))}
          hint={t("roleHint")}
          {...help("inviteRole", t("role"), { company: companyName })}
        >
          {(control) => (
            <Select
              id={control.id}
              name="role_code"
              label={t("role")}
              value={role}
              options={roles.map((item) => ({ value: item.code, label: item.name }))}
              onValueChange={setRole}
              disabled={off}
            />
          )}
        </Field>
        <div className="md:col-span-2">
          <input type="hidden" name="delivery" value={mode} />
          <RadioGroup
            id="invite-delivery"
            label={t("delivery")}
            value={mode}
            onValueChange={(next) => {
              setMode(next === INVITE_BY_LINK ? INVITE_BY_LINK : INVITE_BY_EMAIL);
            }}
            options={[
              { value: INVITE_BY_EMAIL, label: t("byEmail"), hint: t("byEmailHint") },
              { value: INVITE_BY_LINK, label: t("byLink"), hint: t("byLinkHint") },
            ]}
            orientation="horizontal"
            disabled={off}
          />
        </div>
        <div className="flex md:col-span-2 md:justify-end">
          <Button type="submit" variant="primary" loading={pending} disabled={off}>
            {mode === INVITE_BY_LINK ? t("submitLink") : t("submit")}
          </Button>
        </div>
      </form>
    </>
  );
  return (
    <Card data-testid={testId}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description === undefined ? null : <p className="text-sm text-muted">{description}</p>}
      </CardHeader>
      <CardContent className="flex flex-col gap-4" id="invite">
        {waiting && delivery !== undefined ? (
          <DeliveryNotice delivery={delivery} companyName={companyName} />
        ) : (
          form
        )}
      </CardContent>
    </Card>
  );
}
