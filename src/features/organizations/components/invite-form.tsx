"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
import {
  Button,
  Checkbox,
  CopyField,
  Field,
  InlineAlert,
  Input,
  Select,
  submitKeeping,
} from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { inviteAction } from "../actions/invitations";
import type { InvitationDelivery } from "../invitations-rules";
import type { RoleOption } from "../members-rules";
import type { MemberState } from "../schemas";
import { useSupportBlock } from "./support-mode";

/** What an invitation or a new send answers: a link to copy, shown once (the backend keeps only a hash of it). */
export function DeliveryNotice({ delivery }: { delivery: InvitationDelivery }) {
  const t = useTranslations("organizations.invitations.delivery");
  return (
    <InlineAlert tone="success">
      <div className="flex flex-col gap-2" data-testid="delivery">
        <span className="flex items-center gap-1.5 font-semibold">
          <Check className="size-4" aria-hidden="true" />
          {delivery.emailSent
            ? t("sent", { email: delivery.invitation.email })
            : t("created", { email: delivery.invitation.email })}
        </span>
        <span className="text-[13px] text-muted">{t("linkHint")}</span>
        <CopyField
          value={delivery.acceptUrl}
          copyLabel={t("copy")}
          copiedLabel={t("copied")}
          aria-describedby={undefined}
        />
      </div>
    </InlineAlert>
  );
}

/**
 * Email, role and "send the email": invites a person. The role list holds only the roles the company can give and that
 * are below the person. With no free seat the form is off and says why; if the last seat goes while the form is open,
 * the `402 seats_limit` of the backend shows the same text.
 */
export function InviteForm({
  roles,
  disabledReason,
}: {
  roles: readonly RoleOption[];
  /** Set when inviting is not possible now (no free seat): the form is off and this is the reason. */
  disabledReason?: string;
}) {
  const t = useTranslations("organizations.invitations.form");
  const errors = useErrorText();
  const [state, formAction, pending] = useActionState<MemberState, FormData>(inviteAction, {});
  const [role, setRole] = useState(roles[roles.length - 1]?.code ?? "");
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
  return (
    <div className="flex flex-col gap-4" id="invite">
      {reason === undefined ? null : <InlineAlert tone="warning">{reason}</InlineAlert>}
      {roles.length === 0 ? <InlineAlert tone="info">{t("noRoles")}</InlineAlert> : null}
      {notice === undefined ? null : <InlineAlert tone="danger">{notice}</InlineAlert>}
      {delivery === undefined ? null : <DeliveryNotice delivery={delivery} />}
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
        <Checkbox
          name="send_email"
          defaultChecked
          label={t("sendEmail")}
          hint={t("sendEmailHint")}
          disabled={off}
        />
        <div className="flex md:justify-end">
          <Button type="submit" variant="primary" loading={pending} disabled={off}>
            {t("submit")}
          </Button>
        </div>
      </form>
    </div>
  );
}
