"use client";

import { Link2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button, ConfirmDialog, EmptyState, toast } from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { linkIdentityAction, unlinkIdentityAction } from "../actions/privacy";
import { SectionCard } from "./section-card";

/** Accounts of other providers (Google, GitHub...) linked to this one. Only shown when the oauth module is on. */
export function ConnectedList({
  identities,
  available,
}: {
  identities: readonly { provider: string; email: string }[];
  /** Providers the operator turned on and that are not linked yet. */
  available: readonly string[];
}) {
  const t = useTranslations("account.connected");
  const names = useTranslations("auth.providers");
  const status = useTranslations("account.status");
  const [unlinking, setUnlinking] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const errors = useErrorText();
  const fail = (result: { backend?: ErrorView; error?: string }) => {
    toast({
      title: result.backend === undefined ? status("unavailable") : errors.text(result.backend),
      tone: "danger",
    });
  };
  return (
    <SectionCard title={t("title")} description={t("description")}>
      {identities.length === 0 ? (
        <EmptyState icon={Link2} title={t("none")} />
      ) : (
        <ul aria-label={t("title")} className="m-0 flex list-none flex-col gap-3 p-0">
          {identities.map((item) => (
            <li
              key={item.provider}
              className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-surface-2 p-4"
            >
              <div className="flex flex-col">
                <span className="font-semibold">{names(item.provider)}</span>
                <span className="text-[13px] text-muted">{item.email}</span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setUnlinking(item.provider);
                }}
              >
                {t("unlink")}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {available.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {available.map((provider) => (
            <Button
              key={provider}
              variant="secondary"
              onClick={() => {
                startTransition(async () => {
                  const result = await linkIdentityAction(provider);
                  if (result.ok !== true) fail(result);
                });
              }}
            >
              {t("link", { provider: names(provider) })}
            </Button>
          ))}
        </div>
      ) : null}
      <ConfirmDialog
        open={unlinking !== null}
        onOpenChange={(open) => {
          if (!open) setUnlinking(null);
        }}
        title={t("unlinkTitle", { provider: unlinking === null ? "" : names(unlinking) })}
        description={t("unlinkBody")}
        confirmLabel={t("unlink")}
        cancelLabel={t("cancel")}
        pending={pending}
        onConfirm={() => {
          const provider = unlinking;
          if (provider === null) return;
          startTransition(async () => {
            const result = await unlinkIdentityAction(provider);
            setUnlinking(null);
            if (result.ok !== true) fail(result);
          });
        }}
      />
    </SectionCard>
  );
}
