"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { Badge, Button, ConfirmDialog, Dialog, EmptyState, Field, Input } from "@/components/ui";
import { deleteRateAction, saveRateAction } from "../actions/platform";
import { CREDIT_PERMISSIONS as P } from "../state";
import { isDefaultRate, type RateView } from "../rules";
import { useCreditsAction } from "./use-credits-action";
import { useFieldHelp } from "./use-field-help";
import { useFirstField } from "./use-first-field";

interface Draft {
  provider: string;
  model: string;
  input: string;
  output: string;
  cached: string;
}

const blank: Draft = { provider: "", model: "", input: "", output: "", cached: "" };
const draftOf = (rate: RateView): Draft => ({
  provider: rate.provider,
  model: rate.model,
  input: String(rate.inputPerMillion),
  output: String(rate.outputPerMillion),
  cached: rate.cachedInputPerMillion === null ? "" : String(rate.cachedInputPerMillion),
});

function RateDialog({
  rate,
  onOpenChange,
}: {
  rate: RateView | null;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("credits.platform.rates.form");
  const { run, pending, failure } = useCreditsAction();
  const [draft, setDraft] = useState<Draft>(rate === null ? blank : draftOf(rate));
  const editing = rate !== null;
  const help = useFieldHelp("rate");
  // The provider and the model of a rate that exists are fixed: the first field that can change is the input
  const first = useFirstField();
  const opensOn: keyof Draft = editing ? "input" : "provider";
  const set = (patch: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...patch }));
  };
  const text = (
    key: keyof Draft,
    label: string,
    hint?: string,
    mode?: "numeric",
    locked = false,
  ) => (
    <Field label={label} {...help(key, label)} hint={hint}>
      {(control) => (
        <Input
          {...control}
          ref={key === opensOn ? first : undefined}
          value={draft[key]}
          disabled={locked}
          {...(mode === undefined ? {} : { inputMode: mode })}
          onChange={(event) => {
            set({ [key]: event.target.value });
          }}
        />
      )}
    </Field>
  );
  return (
    <Dialog
      open
      onOpenChange={onOpenChange}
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
          <Button
            variant="primary"
            loading={pending}
            data-testid="rate-save"
            onClick={() => {
              run(
                () =>
                  saveRateAction(rate?.id ?? null, {
                    provider: draft.provider,
                    model: draft.model,
                    inputPerMillion: Number(draft.input) || 0,
                    outputPerMillion: Number(draft.output) || 0,
                    cachedInputPerMillion:
                      draft.cached.trim() === "" ? null : Number(draft.cached) || 0,
                  }),
                t("saved"),
                () => {
                  onOpenChange(false);
                },
              );
            }}
          >
            {t("save")}
          </Button>
        </>
      }
    >
      {text("provider", t("provider"), t("providerHint"), undefined, editing)}
      {text("model", t("model"), t("modelHint"), undefined, editing)}
      {text("input", t("input"), undefined, "numeric")}
      {text("output", t("output"), undefined, "numeric")}
      {text("cached", t("cached"), t("cachedHint"), "numeric")}
      {failure === undefined ? null : (
        <p role="alert" className="m-0 text-[13px] font-medium text-danger">
          {failure}
        </p>
      )}
    </Dialog>
  );
}

/** The rates of the platform (credits per million tokens). Used from phase 3 on; the screen says so. */
export function RatesAdmin({
  rates,
  permissions,
}: {
  rates: readonly RateView[];
  permissions: readonly string[];
}) {
  const t = useTranslations("credits.platform.rates");
  const format = useFormatter();
  const [dialog, setDialog] = useState<{ rate: RateView | null } | null>(null);
  const [removing, setRemoving] = useState<RateView | null>(null);
  const remove = useCreditsAction();
  const canCreate = permissions.includes(P.rateCreate);
  const canEdit = permissions.includes(P.rateUpdate);
  const canDelete = permissions.includes(P.rateDelete);
  const name = (value: string) => (value === "*" ? t("any") : value);
  return (
    <div className="flex flex-col gap-4">
      {canCreate ? (
        <div>
          <Button
            variant="primary"
            data-testid="rate-new"
            onClick={() => {
              setDialog({ rate: null });
            }}
          >
            {t("new")}
          </Button>
        </div>
      ) : null}
      {rates.length === 0 ? (
        <EmptyState title={t("empty")} />
      ) : (
        <div className="relative overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[40rem] border-collapse text-sm" data-testid="rates-table">
            <caption className="sr-only">{t("perMillion")}</caption>
            <thead>
              <tr className="border-b border-border bg-surface text-left text-[13px] text-muted">
                <th scope="col" className="px-3 py-2 font-medium">
                  {t("provider")}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {t("model")}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {t("input")}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {t("output")}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {t("cached")}
                </th>
                <th scope="col" className="px-3 py-2">
                  <span className="sr-only">{t("actionsColumn")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rates.map((rate) => (
                <tr
                  key={rate.id}
                  className="border-b border-border last:border-b-0"
                  data-testid="rate-row"
                >
                  <td className="px-3 py-2">{name(rate.provider)}</td>
                  <td className="px-3 py-2">
                    {name(rate.model)}{" "}
                    {isDefaultRate(rate) ? <Badge tone="neutral">{t("default")}</Badge> : null}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {format.number(rate.inputPerMillion)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {format.number(rate.outputPerMillion)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {rate.cachedInputPerMillion === null
                      ? t("cachedSame")
                      : format.number(rate.cachedInputPerMillion)}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-2">
                      {canEdit ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setDialog({ rate });
                          }}
                        >
                          {t("edit")}
                        </Button>
                      ) : null}
                      {canDelete && !isDefaultRate(rate) ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setRemoving(rate);
                          }}
                        >
                          {t("delete")}
                        </Button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {dialog === null ? null : (
        <RateDialog
          key={dialog.rate?.id ?? "new"}
          rate={dialog.rate}
          onOpenChange={(next) => {
            if (!next) setDialog(null);
          }}
        />
      )}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(next) => {
          if (!next) setRemoving(null);
        }}
        title={t("deleteTitle")}
        description={removing === null ? "" : t("deleteBody", { model: removing.model })}
        confirmLabel={t("delete")}
        cancelLabel={t("form.cancel")}
        confirmVariant="danger"
        pending={remove.pending}
        error={remove.failure}
        onConfirm={() => {
          if (removing === null) return;
          remove.run(
            () => deleteRateAction(removing.id),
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
