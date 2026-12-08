"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  ConfirmDialog,
  Dialog,
  EmptyState,
  Field,
  Input,
  Switch,
} from "@/components/ui";
import { deletePackAction, savePackAction } from "../actions/platform";
import { CREDIT_PERMISSIONS as P } from "../state";
import type { PackView } from "../rules";
import { useCreditsAction } from "./use-credits-action";

export type PackRow = PackView & { priceText: string };

interface Draft {
  name: string;
  credits: string;
  price: string;
  currency: string;
  isActive: boolean;
  sortOrder: string;
}

const blank: Draft = {
  name: "",
  credits: "",
  price: "",
  currency: "USD",
  isActive: true,
  sortOrder: "0",
};
const draftOf = (pack: PackRow): Draft => ({
  name: pack.name,
  credits: String(pack.credits),
  price: pack.priceText,
  currency: pack.currency,
  isActive: pack.isActive,
  sortOrder: String(pack.sortOrder),
});

function PackDialog({
  pack,
  open,
  onOpenChange,
}: {
  pack: PackRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("credits.platform.packs.form");
  const { run, pending, failure, clear } = useCreditsAction();
  const [draft, setDraft] = useState<Draft>(pack === null ? blank : draftOf(pack));
  const editing = pack !== null;
  const set = (patch: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...patch }));
  };
  const submit = () => {
    run(
      () =>
        savePackAction(pack?.id ?? null, {
          name: draft.name,
          credits: Number(draft.credits) || 0,
          price: editing ? "1" : draft.price,
          currency: draft.currency,
          isActive: draft.isActive,
          sortOrder: Number(draft.sortOrder) || 0,
        }),
      t("saved"),
      () => {
        onOpenChange(false);
      },
    );
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) clear();
      }}
      title={editing ? t("editTitle") : t("createTitle")}
      description={editing ? t("fixed") : undefined}
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => {
              onOpenChange(false);
            }}
          >
            {t("cancel")}
          </Button>
          <Button variant="primary" loading={pending} onClick={submit} data-testid="pack-save">
            {t("save")}
          </Button>
        </>
      }
    >
      <Field label={t("name")}>
        {(control) => (
          <Input
            {...control}
            value={draft.name}
            maxLength={150}
            onChange={(event) => {
              set({ name: event.target.value });
            }}
          />
        )}
      </Field>
      {editing ? null : (
        <>
          <Field label={t("credits")}>
            {(control) => (
              <Input
                {...control}
                inputMode="numeric"
                value={draft.credits}
                onChange={(event) => {
                  set({ credits: event.target.value });
                }}
              />
            )}
          </Field>
          <Field label={t("price")} hint={t("priceHint")}>
            {(control) => (
              <Input
                {...control}
                inputMode="decimal"
                value={draft.price}
                onChange={(event) => {
                  set({ price: event.target.value });
                }}
              />
            )}
          </Field>
          <Field label={t("currency")} hint={t("currencyHint")}>
            {(control) => (
              <Input
                {...control}
                maxLength={3}
                value={draft.currency}
                onChange={(event) => {
                  set({ currency: event.target.value.toUpperCase() });
                }}
              />
            )}
          </Field>
        </>
      )}
      <Field label={t("sortOrder")} hint={t("sortOrderHint")}>
        {(control) => (
          <Input
            {...control}
            inputMode="numeric"
            value={draft.sortOrder}
            onChange={(event) => {
              set({ sortOrder: event.target.value });
            }}
          />
        )}
      </Field>
      <Switch
        checked={draft.isActive}
        onCheckedChange={(isActive) => {
          set({ isActive });
        }}
        label={t("isActive")}
      />
      {failure === undefined ? null : (
        <p role="alert" className="m-0 text-[13px] font-medium text-danger">
          {failure}
        </p>
      )}
    </Dialog>
  );
}

/** The packs of the platform: cards with edit and delete, and "New pack". Each button follows the permission; the action asks again. */
export function PacksAdmin({
  packs,
  permissions,
}: {
  packs: readonly PackRow[];
  permissions: readonly string[];
}) {
  const t = useTranslations("credits.platform.packs");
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
                    <p className="m-0 font-semibold">{pack.name}</p>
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
        <PackDialog key={editing?.id ?? "new"} pack={editing} open={open} onOpenChange={setOpen} />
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
