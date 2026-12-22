"use client";

import { useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { useState, useTransition } from "react";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  InlineAlert,
} from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { ClosePreview } from "../dal/company";
import type { CompanyState } from "../schemas";
import { ClosePanel } from "./close-panel";

export interface DangerActions {
  close: (typed: string) => Promise<CompanyState>;
  undo: () => Promise<CompanyState>;
  leave: () => Promise<CompanyState>;
}

/**
 * Danger zone of a company: close it (who holds `organization.close`) and leave it (any member but the owner). Closing
 * is the panel the platform console uses too (`ClosePanel`). A support visit may not leave or close: `blockedReason`
 * says why and turns those buttons off.
 */
export function DangerZone({
  companyName,
  preview,
  previewFailed,
  daysLeft,
  canClose,
  canLeave,
  actions,
  blockedReason = null,
}: {
  companyName: string;
  preview: ClosePreview | null;
  previewFailed: boolean;
  /** Whole days until a scheduled closing (computed on the server, so the page renders the same everywhere). */
  daysLeft: number | null;
  canClose: boolean;
  /** The owner does not leave: it hands the company over or closes it (as the approved mockup draws it). */
  canLeave: boolean;
  actions: DangerActions;
  /** A support visit blocks closing and leaving: the reason to show (`null`: nothing blocks them). */
  blockedReason?: string | null;
}) {
  const t = useTranslations("organizations.danger");
  const errors = useErrorText();
  const [leaving, setLeaving] = useState(false);
  const [pending, startTransition] = useTransition();
  const [failure, setFailure] = useState<CompanyState["view"]>(undefined);

  const leave = () => {
    startTransition(async () => {
      const result = await actions.leave();
      setFailure(result.view);
      setLeaving(false);
    });
  };

  return (
    <div className="flex flex-col gap-5">
      {failure === undefined ? null : (
        <InlineAlert tone="danger">{errors.text(failure)}</InlineAlert>
      )}

      {canClose ? (
        <ClosePanel
          companyName={companyName}
          preview={preview}
          previewFailed={previewFailed}
          daysLeft={daysLeft}
          actions={actions}
          blockedReason={blockedReason}
        />
      ) : null}

      {canLeave ? (
        <Card className="max-w-[560px]">
          <CardHeader>
            <CardTitle>{t("leave.title", { name: companyName })}</CardTitle>
            <p className="text-sm text-muted">{t("leave.body")}</p>
          </CardHeader>
          <CardContent>
            <Button
              variant="danger"
              disabled={blockedReason !== null}
              title={blockedReason ?? undefined}
              onClick={() => {
                setFailure(undefined);
                setLeaving(true);
              }}
            >
              {t("leave.button")}
            </Button>
          </CardContent>
        </Card>
      ) : null}
      {canClose && !canLeave && blockedReason === null ? (
        // The owner looks for the way out here: it is handing the company over first
        <Card className="max-w-[560px]" data-testid="owner-leave">
          <CardHeader>
            <CardTitle>{t("leave.title", { name: companyName })}</CardTitle>
            <p className="text-sm text-muted">{t("leave.ownerBody", { name: companyName })}</p>
          </CardHeader>
          <CardContent>
            <Button asChild variant="secondary">
              <Link href="/org/members">{t("leave.ownerButton")}</Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}
      {canLeave ? (
        <ConfirmDialog
          open={leaving}
          onOpenChange={setLeaving}
          title={t("leave.confirmTitle", { name: companyName })}
          description={t("leave.confirmBody")}
          confirmLabel={t("leave.confirm")}
          cancelLabel={t("cancel")}
          pending={pending}
          onConfirm={leave}
        />
      ) : null}
    </div>
  );
}
