"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Button, DatePicker, Dialog, Field, Input, RadioGroup } from "@/components/ui";
import { giveSubscriptionAction, searchTargetsAction } from "../actions/subscriptions-admin";
import { periodEndIssue, type Target } from "../admin-rules";
import { Failure, PlanSelect, useAdminAction, type PlanChoice } from "./admin-dialog-parts";

/** Who a gift goes to: type to search companies (or users, in a single-company app) and pick one of the results. */
function TargetPicker({
  value,
  onChange,
  single,
}: {
  value: string;
  onChange: (target: Target) => void;
  single: boolean;
}) {
  const t = useTranslations("billing.admin.giveDialog");
  const [text, setText] = useState("");
  const [found, setFound] = useState<Target[]>([]);
  useEffect(() => {
    if (text.trim().length < 2) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void searchTargetsAction(text).then((result) => {
        if (!cancelled) setFound(result.targets);
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [text]);
  const searching = text.trim().length >= 2;
  const shown = searching ? found : [];
  return (
    <Field label={single ? t("targetUser") : t("target")} hint={t("targetHint")} required>
      {(control) => (
        <div className="flex flex-col gap-2">
          <Input
            {...control}
            value={text}
            placeholder={t("targetSearch")}
            autoComplete="off"
            onChange={(event) => {
              setText(event.target.value);
            }}
          />
          {shown.length > 0 ? (
            <RadioGroup
              label={single ? t("targetUser") : t("target")}
              value={value}
              onValueChange={(next) => {
                const target = shown.find((item) => item.id === next);
                if (target !== undefined) onChange(target);
              }}
              options={shown.map((item) => ({ value: item.id, label: item.label }))}
            />
          ) : searching ? (
            <p className="m-0 text-[13px] text-muted">{t("targetEmpty")}</p>
          ) : null}
        </div>
      )}
    </Field>
  );
}

/**
 * "Give a plan": no payment. In a list the person searches the company (or the user); from the page of a company the
 * target is fixed. The last day is optional: without it the plan decides how long the gift lasts.
 */
export function GiveDialog({
  fixed,
  plans,
  single,
  onClose,
}: {
  fixed: Target | null;
  plans: readonly PlanChoice[];
  single: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("billing.admin");
  const [target, setTarget] = useState<Target | null>(fixed);
  const [plan, setPlan] = useState("");
  const [day, setDay] = useState("");
  const { run, pending, failure } = useAdminAction(t("giveDialog.done"), onClose);
  const issue = day === "" ? null : periodEndIssue(day, new Date());
  const ready = target !== null && plan !== "" && issue === null;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("giveDialog.title")}
      description={t("giveDialog.body")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("cancelLabel")}
          </Button>
          <Button
            variant="primary"
            loading={pending}
            disabled={!ready}
            onClick={() => {
              if (target === null) return;
              run(() => giveSubscriptionAction(target.kind, target.id, plan, day));
            }}
          >
            {t("giveDialog.confirm")}
          </Button>
        </>
      }
    >
      {fixed === null ? (
        <TargetPicker value={target?.id ?? ""} onChange={setTarget} single={single} />
      ) : (
        <p className="m-0 text-sm font-semibold">{fixed.label}</p>
      )}
      <PlanSelect
        plans={plans}
        value={plan}
        onChange={setPlan}
        label={t("giveDialog.plan")}
        placeholder={t("giveDialog.planPlaceholder")}
      />
      <Field
        label={t("giveDialog.end")}
        hint={t("giveDialog.endHint")}
        error={issue === null ? undefined : t(`errors.${issue}`)}
      >
        {(control) => (
          <DatePicker {...control} value={day} onValueChange={setDay} invalid={issue !== null} />
        )}
      </Field>
      <Failure text={failure} />
    </Dialog>
  );
}
