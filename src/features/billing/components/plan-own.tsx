"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button, Field, Input, Select } from "@/components/ui";
import { KEY, METRIC_PERIODS, metricOf, type LimitRow, type PlanDraft } from "../plan-draft";
import { Folded } from "./folded";
import { useFieldHelp } from "./use-field-help";

/*
 * Something of the app that no module declares: it can still be added by the name its code asks for, folded, because almost
 * nobody needs it (a module that declares it appears in the list by itself, with its name in every language).
 */

interface Props {
  draft: PlanDraft;
  onChange: (next: PlanDraft) => void;
}

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <div>
      <Button variant="secondary" onClick={onClick}>
        <Plus aria-hidden="true" />
        {label}
      </Button>
    </div>
  );
}

export function AddOwnFeature({ draft, onChange }: Props) {
  const t = useTranslations("billing.editor.features");
  const help = useFieldHelp("plan");
  const [name, setName] = useState("");
  const [wrong, setWrong] = useState(false);
  const add = () => {
    const code = name.trim();
    if (!KEY.test(code)) {
      setWrong(true);
      return;
    }
    if (!draft.features.includes(code)) onChange({ ...draft, features: [...draft.features, code] });
    setName("");
    setWrong(false);
  };
  return (
    <Folded title={t("own.add")}>
      <p className="m-0 text-[13px] text-muted">{t("own.body")}</p>
      <Field
        label={t("own.name")}
        {...help("features", t("own.name"))}
        error={wrong ? t("own.wrong") : undefined}
      >
        {(control) => (
          <Input
            {...control}
            data-testid="own-feature"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={name}
            invalid={wrong}
            onChange={(event) => {
              setName(event.target.value);
              setWrong(false);
            }}
          />
        )}
      </Field>
      <AddButton label={t("own.button")} onClick={add} />
    </Folded>
  );
}

export function AddOwnLimit({ draft, onChange }: Props) {
  const t = useTranslations("billing.editor.limits");
  const wordsOf = useTranslations("billing.editor.features.own");
  const help = useFieldHelp("plan");
  const [row, setRow] = useState<LimitRow>({ name: "", period: "month", limit: "" });
  const [wrong, setWrong] = useState(false);
  const add = () => {
    if (!KEY.test(row.name.trim()) || row.limit.trim() === "") {
      setWrong(true);
      return;
    }
    const metric = metricOf(row);
    onChange({
      ...draft,
      limits: [...draft.limits.filter((item) => metricOf(item) !== metric), row],
    });
    setRow({ name: "", period: "month", limit: "" });
    setWrong(false);
  };
  return (
    <Folded title={t("own.add")}>
      <p className="m-0 text-[13px] text-muted">{t("own.body")}</p>
      <div className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_7rem_9rem]">
        <Field
          label={t("name")}
          {...help("limitName", t("name"))}
          error={
            wrong
              ? KEY.test(row.name.trim())
                ? t("own.amountMissing")
                : wordsOf("wrong")
              : undefined
          }
        >
          {(control) => (
            <Input
              {...control}
              data-testid="own-limit"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={row.name}
              onChange={(event) => {
                setRow({ ...row, name: event.target.value });
                setWrong(false);
              }}
            />
          )}
        </Field>
        <Field label={t("amount")} {...help("limitAmount", t("amount"))}>
          {(control) => (
            <Input
              {...control}
              inputMode="numeric"
              value={row.limit}
              onChange={(event) => {
                setRow({ ...row, limit: event.target.value });
                setWrong(false);
              }}
            />
          )}
        </Field>
        <Field label={t("period")} {...help("limitPeriod", t("period"))}>
          {(control) => (
            <Select
              id={control.id}
              label={t("period")}
              value={row.period}
              options={METRIC_PERIODS.map((period) => ({
                value: period,
                label: t(`periods.${period}`),
              }))}
              onValueChange={(value) => {
                const period = METRIC_PERIODS.find((item) => item === value);
                if (period !== undefined) setRow({ ...row, period });
              }}
            />
          )}
        </Field>
      </div>
      <AddButton label={t("own.button")} onClick={add} />
    </Folded>
  );
}

export function AddOwnCredit({ draft, onChange }: Props) {
  const t = useTranslations("billing.editor.credits");
  const wordsOf = useTranslations("billing.editor.features.own");
  const help = useFieldHelp("plan");
  const [type, setType] = useState("");
  const [wrong, setWrong] = useState(false);
  const add = () => {
    const code = type.trim();
    if (!KEY.test(code)) {
      setWrong(true);
      return;
    }
    if (!draft.credits.some((row) => row.type.trim() === code))
      onChange({ ...draft, credits: [...draft.credits, { type: code, credits: "" }] });
    setType("");
    setWrong(false);
  };
  return (
    <Folded title={t("own.add")}>
      <p className="m-0 text-[13px] text-muted">{t("own.body")}</p>
      <Field
        label={t("type")}
        {...help("creditType", t("type"))}
        error={wrong ? wordsOf("wrong") : undefined}
      >
        {(control) => (
          <Input
            {...control}
            data-testid="own-credit"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={type}
            onChange={(event) => {
              setType(event.target.value);
              setWrong(false);
            }}
          />
        )}
      </Field>
      <AddButton label={t("own.button")} onClick={add} />
    </Folded>
  );
}
