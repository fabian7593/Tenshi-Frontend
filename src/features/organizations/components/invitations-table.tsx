"use client";

import { MailPlus } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Badge,
  ConfirmDialog,
  DataTable,
  DropdownMenuItem,
  InlineAlert,
  toast,
  type DataColumn,
  type DataFilter,
} from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { TableState } from "@/lib/table";
import { resendInvitationAction, revokeInvitationAction } from "../actions/invitations";
import {
  INVITATIONS_TABLE,
  INVITATION_STATUSES,
  canRevoke,
  type InvitationDelivery,
  type InvitationStatus,
} from "../invitations-rules";
import { DeliveryNotice } from "./delivery-notice";
import { useSupportBlock } from "./support-mode";

/** One row of the invitation table, worked out on the server (names of roles, who invited). */
export interface InvitationView {
  id: string;
  email: string;
  roleName: string | null;
  status: InvitationStatus;
  expiresAt: string;
  invitedBy: string;
  canResend: boolean;
}

const TONES: Record<InvitationStatus, "warning" | "success" | "neutral" | "danger"> = {
  pending: "warning",
  accepted: "success",
  expired: "neutral",
  canceled: "danger",
};

/**
 * The invitations the company sent: state, role, who invited and when it expires. A pending one can be canceled; a
 * pending or expired one can be sent again (a new link, shown once). Accepted and canceled ones are history.
 */
export function InvitationsTable({
  rows,
  total,
  state,
  companyName,
  error,
}: {
  rows: readonly InvitationView[];
  total: number;
  state: TableState;
  companyName: string;
  error?: boolean;
}) {
  const t = useTranslations("organizations.invitations");
  const format = useFormatter();
  const errors = useErrorText();
  const [pending, startTransition] = useTransition();
  const [revoking, setRevoking] = useState<InvitationView | null>(null);
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const [delivery, setDelivery] = useState<InvitationDelivery | null>(null);
  const inviteBlock = useSupportBlock("organization.invite");

  /** Sends it again with a new link; `sendEmail` false only makes the link, for the person who invites to share. */
  const resend = (row: InvitationView, sendEmail: boolean) => {
    setFailure(undefined);
    setDelivery(null);
    startTransition(async () => {
      const result = await resendInvitationAction(row.id, sendEmail);
      if (result.delivery !== undefined) setDelivery(result.delivery);
      else if (result.view !== undefined) setFailure(errors.text(result.view));
    });
  };
  const revoke = (row: InvitationView) => {
    startTransition(async () => {
      const result = await revokeInvitationAction(row.id);
      if (result.ok === true) {
        setRevoking(null);
        toast({ title: t("revoke.done", { email: row.email }), tone: "success" });
      } else setFailure(errors.text(result.view));
    });
  };

  const date = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium" });
  const columns: DataColumn<InvitationView>[] = [
    {
      id: "email",
      header: t("columns.email"),
      sortKey: "email",
      fixed: true,
      card: "title",
      cell: (row) => <span className="truncate font-semibold">{row.email}</span>,
    },
    {
      id: "status",
      header: t("columns.status"),
      sortKey: "status",
      cell: (row) => <Badge tone={TONES[row.status]}>{t(`status.${row.status}`)}</Badge>,
    },
    {
      id: "role",
      header: t("columns.role"),
      sortKey: "role_code",
      cell: (row) =>
        row.roleName === null ? (
          <Badge tone="neutral">{t("otherRole")}</Badge>
        ) : (
          <Badge tone="violet">{row.roleName}</Badge>
        ),
    },
    { id: "invitedBy", header: t("columns.invitedBy"), priority: 3, cell: (row) => row.invitedBy },
    {
      id: "expires",
      header: t("columns.expires"),
      sortKey: "expires_at",
      priority: 2,
      // An accepted or canceled one no longer expires
      cell: (row) =>
        row.status === "pending" || row.status === "expired" ? date(row.expiresAt) : "",
    },
  ];
  const filters: DataFilter[] = [
    {
      id: "status",
      label: t("columns.status"),
      options: INVITATION_STATUSES.map((value) => ({ value, label: t(`status.${value}`) })),
    },
  ];

  return (
    <div className="flex flex-col gap-3">
      {delivery === null ? null : <DeliveryNotice delivery={delivery} companyName={companyName} />}
      {failure === undefined || revoking !== null ? null : (
        <InlineAlert tone="danger">{failure}</InlineAlert>
      )}
      <DataTable
        label={t("title")}
        rows={rows}
        total={total}
        state={state}
        spec={INVITATIONS_TABLE}
        rowId={(row) => row.id}
        rowLabel={(row) => row.email}
        columns={columns}
        filters={filters}
        searchPlaceholder={t("search")}
        error={error}
        empty={{ icon: MailPlus, title: t("empty.title"), description: t("empty.body") }}
        rowActions={(row) =>
          row.canResend || canRevoke(row) ? (
            <>
              {row.canResend ? (
                <>
                  <DropdownMenuItem
                    disabled={inviteBlock !== null}
                    title={inviteBlock ?? undefined}
                    onSelect={() => {
                      resend(row, true);
                    }}
                  >
                    {t("actions.resend")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={inviteBlock !== null}
                    title={inviteBlock ?? undefined}
                    onSelect={() => {
                      resend(row, false);
                    }}
                  >
                    {t("actions.newLink")}
                  </DropdownMenuItem>
                </>
              ) : null}
              {canRevoke(row) ? (
                <DropdownMenuItem
                  danger
                  disabled={inviteBlock !== null}
                  title={inviteBlock ?? undefined}
                  onSelect={() => {
                    setFailure(undefined);
                    setRevoking(row);
                  }}
                >
                  {t("actions.revoke")}
                </DropdownMenuItem>
              ) : null}
            </>
          ) : null
        }
      />
      <ConfirmDialog
        open={revoking !== null}
        onOpenChange={(next) => {
          if (!next) setRevoking(null);
        }}
        title={t("revoke.title", { email: revoking?.email ?? "", company: companyName })}
        description={t("revoke.body")}
        confirmLabel={t("revoke.confirm")}
        cancelLabel={t("revoke.cancel")}
        pending={pending}
        error={failure}
        onConfirm={() => {
          if (revoking !== null) revoke(revoking);
        }}
      />
    </div>
  );
}
