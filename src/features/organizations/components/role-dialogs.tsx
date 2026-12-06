"use client";

import { useTranslations } from "next-intl";
import { ConfirmDialog } from "@/components/ui";

/** The two questions of the editor before something that is hard to undo: back to the template, and delete. */

/** Asks before the copy of the company goes away and the template takes its place. */
export function ResetRoleDialog({
  open,
  onOpenChange,
  roleName,
  pending,
  error,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roleName: string;
  pending: boolean;
  error?: string;
  onConfirm: () => void;
}) {
  const t = useTranslations("organizations.roles.reset");
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("title", { name: roleName })}
      description={t("body", { name: roleName })}
      confirmLabel={t("confirm")}
      cancelLabel={t("cancel")}
      pending={pending}
      error={error}
      onConfirm={onConfirm}
    />
  );
}

/** Delete a role of the company's own: the name of the role typed to confirm. */
export function DeleteRoleDialog({
  open,
  onOpenChange,
  roleName,
  pending,
  error,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roleName: string;
  pending: boolean;
  error?: string;
  onConfirm: (typed: string) => void;
}) {
  const t = useTranslations("organizations.roles.delete");
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("title", { name: roleName })}
      description={t("body")}
      confirmLabel={t("confirm")}
      cancelLabel={t("cancel")}
      confirmText={roleName}
      confirmVariant="danger"
      pending={pending}
      error={error}
      onConfirm={onConfirm}
    />
  );
}
