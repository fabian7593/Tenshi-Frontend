"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button, ConfirmDialog, Dialog, Field, Select } from "@/components/ui";
import type { RoleOption } from "../members-rules";

/** The windows of a member row: change the role, remove, reactivate, hand the company over. */

const RESERVED = "__default";

const asOptions = (roles: readonly RoleOption[]) =>
  roles.map((role) => ({ value: role.code, label: role.name }));

/** The role select of a member: only the roles the person may give (the list comes already narrowed). */
export function ChangeRoleDialog({
  open,
  onOpenChange,
  memberName,
  currentRole,
  roles,
  pending,
  error,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  memberName: string;
  currentRole: string;
  roles: readonly RoleOption[];
  pending: boolean;
  error?: string;
  onSave: (roleCode: string) => void;
}) {
  const t = useTranslations("organizations.members.changeRole");
  const common = useTranslations("organizations.members");
  const [chosen, setChosen] = useState<string | null>(null);
  const value = chosen ?? (roles.some((role) => role.code === currentRole) ? currentRole : "");
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setChosen(null);
        onOpenChange(next);
      }}
      title={t("title", { name: memberName })}
      description={t("body", { name: memberName })}
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => {
              onOpenChange(false);
            }}
          >
            {common("cancel")}
          </Button>
          <Button
            variant="primary"
            loading={pending}
            disabled={value === "" || value === currentRole}
            onClick={() => {
              onSave(value);
            }}
          >
            {t("save")}
          </Button>
        </>
      }
    >
      <Field label={t("role")}>
        {(control) => (
          <Select
            id={control.id}
            label={t("role")}
            value={value}
            options={asOptions(roles)}
            placeholder={t("pick")}
            onValueChange={setChosen}
          />
        )}
      </Field>
      {roles.length === 0 ? <p className="text-sm text-muted">{t("noRoles")}</p> : null}
      {error === undefined ? null : (
        <p role="alert" className="text-[13px] font-medium text-danger">
          {error}
        </p>
      )}
    </Dialog>
  );
}

/** Asks before taking someone out of the company. */
export function RemoveMemberDialog({
  open,
  onOpenChange,
  memberName,
  companyName,
  pending,
  error,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  memberName: string;
  companyName: string;
  pending: boolean;
  error?: string;
  onConfirm: () => void;
}) {
  const t = useTranslations("organizations.members.remove");
  const common = useTranslations("organizations.members");
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("title", { name: memberName })}
      description={t("body", { name: memberName, company: companyName })}
      confirmLabel={t("confirm")}
      cancelLabel={common("cancel")}
      pending={pending}
      error={error}
      onConfirm={onConfirm}
    />
  );
}

/**
 * Asks before a suspended member works again: they take a seat, so a plan with no room says so here (`402 seats_limit`)
 * while the one plan sheet of the app offers to change the plan (to who may). A member paused by the plan comes back by
 * itself when the plan grows; this is the way to choose who comes back first.
 */
export function ReactivateMemberDialog({
  open,
  onOpenChange,
  memberName,
  pausedByPlan,
  pending,
  error,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  memberName: string;
  pausedByPlan: boolean;
  pending: boolean;
  error?: string;
  onConfirm: () => void;
}) {
  const t = useTranslations("organizations.members.reactivate");
  const common = useTranslations("organizations.members");
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("title", { name: memberName })}
      description={pausedByPlan ? t("bodyPlan") : t("body")}
      confirmLabel={t("confirm")}
      cancelLabel={common("cancel")}
      confirmVariant="primary"
      pending={pending}
      error={error}
      onConfirm={onConfirm}
    />
  );
}

/**
 * The hand-over of the company: what happens, the role the previous owner keeps, and the name of the company typed to
 * confirm. `roles` are the roles the company can give below the owner. Without a choice the backend decides.
 */
export function TransferDialog({
  open,
  onOpenChange,
  memberName,
  companyName,
  roles,
  pending,
  error,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  memberName: string;
  companyName: string;
  roles: readonly RoleOption[];
  pending: boolean;
  error?: string;
  /** `previousRole` is `null` when the owner lets the system choose. */
  onConfirm: (previousRole: string | null, typed: string) => void;
}) {
  const t = useTranslations("organizations.transfer");
  const common = useTranslations("organizations.members");
  const [role, setRole] = useState(RESERVED);
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setRole(RESERVED);
        onOpenChange(next);
      }}
      title={t("title", { name: memberName, company: companyName })}
      description={t("body", { name: memberName, company: companyName })}
      confirmLabel={t("confirm")}
      cancelLabel={common("cancel")}
      confirmText={companyName}
      pending={pending}
      error={error}
      onConfirm={(typed) => {
        onConfirm(role === RESERVED ? null : role, typed);
      }}
      className="max-w-lg"
    >
      <ul className="m-0 flex list-disc flex-col gap-1.5 ps-5 text-sm text-muted">
        <li>{t("effectOwner", { name: memberName })}</li>
        <li>{t("effectYou", { name: memberName })}</li>
        <li>{t("effectSignIn")}</li>
      </ul>
      <Field label={t("roleLabel")} hint={t("roleHint")}>
        {(control) => (
          <Select
            id={control.id}
            label={t("roleLabel")}
            value={role}
            options={[{ value: RESERVED, label: t("roleDefault") }, ...asOptions(roles)]}
            onValueChange={setRole}
          />
        )}
      </Field>
    </ConfirmDialog>
  );
}
