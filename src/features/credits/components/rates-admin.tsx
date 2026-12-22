"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { Badge, Button, ConfirmDialog, EmptyState } from "@/components/ui";
import { deleteRateAction } from "../actions/platform";
import { CREDIT_PERMISSIONS as P } from "../state";
import type { RateOption } from "../rate-rules";
import { isDefaultRate, type RateView } from "../rules";
import { RateDialog } from "./rate-dialog";
import { useCreditsAction } from "./use-credits-action";
import { useProviderName } from "./use-provider-name";

/** The rates of the platform (credits per million tokens). Used from phase 3 on; the screen says so. */
export function RatesAdmin({
  rates,
  options = [],
  permissions,
}: {
  rates: readonly RateView[];
  /** What the dialog offers (`GET /ai_credit_rate/options`); without it, the providers and models of the rates. */
  options?: readonly RateOption[];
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
  const providerName = useProviderName();
  const name = (value: string) => (value === "*" ? t("any") : value);
  const choices: readonly RateOption[] =
    options.length > 0
      ? options
      : [...new Set(rates.map((item) => item.provider).filter((item) => item !== "*"))].map(
          (provider) => ({
            provider,
            configured: false,
            models: rates
              .filter((item) => item.provider === provider && item.model !== "*")
              .map((item) => ({ model: item.model, configured: false })),
          }),
        );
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
                  <td className="px-3 py-2">
                    {rate.provider === "*" ? t("any") : providerName(rate.provider)}
                  </td>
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
          options={choices}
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
