"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { inLanguage } from "@/lib/i18n/translations";
import { useState } from "react";
import { Badge, Button, Card, CardContent, ConfirmDialog, EmptyState } from "@/components/ui";
import { deletePackAction } from "../actions/platform";
import { CREDIT_PERMISSIONS as P } from "../state";
import { PackDialog, type PackRow } from "./pack-dialog";
import { useCreditsAction } from "./use-credits-action";

/** The packs of the platform: cards with edit and delete, and "New pack". Each button follows the permission; the action asks again. */
export function PacksAdmin({
  packs,
  languages,
  currency,
  permissions,
}: {
  packs: readonly PackRow[];
  /** The active languages of the platform: the name of a pack can be written in each one. */
  languages: readonly string[];
  /** The one currency of the project (`billing.currency`): a new pack is in it. */
  currency: string;
  permissions: readonly string[];
}) {
  const t = useTranslations("credits.platform.packs");
  const locale = useLocale();
  const format = useFormatter();
  const [editing, setEditing] = useState<PackRow | null>(null);
  const [open, setOpen] = useState(false);
  const [removing, setRemoving] = useState<PackRow | null>(null);
  const remove = useCreditsAction();
  const canCreate = permissions.includes(P.packCreate);
  const canEdit = permissions.includes(P.packUpdate);
  const canDelete = permissions.includes(P.packDelete);
  const openDialog = (pack: PackRow | null) => {
    setEditing(pack);
    setOpen(true);
  };
  return (
    <div className="flex flex-col gap-4">
      {canCreate ? (
        <div>
          <Button
            variant="primary"
            onClick={() => {
              openDialog(null);
            }}
            data-testid="pack-new"
          >
            {t("new")}
          </Button>
        </div>
      ) : null}
      {packs.length === 0 ? (
        <EmptyState title={t("empty")} />
      ) : (
        <ul
          className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3"
          data-testid="admin-pack-list"
        >
          {packs.map((pack) => (
            <li key={pack.id}>
              <Card data-testid={`admin-pack-${String(pack.id)}`}>
                <CardContent className="flex flex-col gap-2 pt-5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="m-0 font-semibold">
                      {inLanguage(pack.name, pack.translations, locale)}
                    </p>
                    <Badge tone={pack.isActive ? "success" : "neutral"}>
                      {pack.isActive ? t("active") : t("inactive")}
                    </Badge>
                  </div>
                  <p className="m-0 text-sm text-muted">
                    {t("credits", { count: format.number(pack.credits) })} · {pack.priceText}
                  </p>
                  <p className="m-0 text-[13px] text-muted">
                    {t("order", { order: pack.sortOrder })}
                  </p>
                  <div className="flex gap-2">
                    {canEdit ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          openDialog(pack);
                        }}
                      >
                        {t("edit")}
                      </Button>
                    ) : null}
                    {canDelete ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setRemoving(pack);
                        }}
                      >
                        {t("delete")}
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {open ? (
        <PackDialog
          key={editing?.id ?? "new"}
          pack={editing}
          languages={languages}
          currency={currency}
          open={open}
          onOpenChange={setOpen}
        />
      ) : null}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(next) => {
          if (!next) setRemoving(null);
        }}
        title={t("deleteTitle")}
        description={removing === null ? "" : t("deleteBody", { name: removing.name })}
        confirmLabel={t("delete")}
        cancelLabel={t("form.cancel")}
        confirmVariant="danger"
        pending={remove.pending}
        error={remove.failure}
        onConfirm={() => {
          if (removing === null) return;
          remove.run(
            () => deletePackAction(removing.id),
            t("form.deleted"),
            () => {
              setRemoving(null);
            },
          );
        }}
      />
    </div>
  );
}
