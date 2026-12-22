"use client";

import { useTimeZone, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Button, DatePicker, Dialog, Field, Input, RadioGroup } from "@/components/ui";
import { giveSubscriptionAction, searchTargetsAction } from "../actions/subscriptions-admin";
import {
  GIFT_LENGTHS,
  giftSeatsOf,
  isGiftLength,
  periodEndIssue,
  type GiftLength,
  type Target,
} from "../admin-rules";
import {
  Failure,
  GiftSeats,
  PlanSelect,
  useAdminAction,
  type PlanChoice,
} from "./admin-dialog-parts";
import { useFieldHelp } from "./use-field-help";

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
  const help = useFieldHelp("admin");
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
    <Field
      label={single ? t("targetUser") : t("target")}
      {...help(single ? "targetUser" : "target", single ? t("targetUser") : t("target"))}
      hint={t("targetHint")}
      required
    >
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
 * "Give a plan": a complimentary plan, never charged. In a list the person searches the company (or the user); from the
 * page of a company the target is fixed. Then the plan, how many people fit (optional, only where the seats are counted)
 * and how long it lasts: with no end, until a day (only then the day is asked) or one period. What the backend refuses is
 * written next to its field.
 */
export function GiveDialog({
  fixed,
  plans,
  single,
  seatsOn,
  onClose,
}: {
  fixed: Target | null;
  plans: readonly PlanChoice[];
  single: boolean;
  /** The app counts the people of a company: a gift may say how many fit. */
  seatsOn: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("billing.admin");
  const gift = useTranslations("billing.gift");
  const help = useFieldHelp("admin");
  const [target, setTarget] = useState<Target | null>(fixed);
  const [plan, setPlan] = useState("");
  const [people, setPeople] = useState("");
  const [length, setLength] = useState<GiftLength>("forever");
  const [day, setDay] = useState("");
  const { run, pending, failure, issues } = useAdminAction(t("giveDialog.done"), onClose);
  const zone = useTimeZone() ?? "UTC";
  const until = length === "until";
  const issue = !until || day === "" ? null : periodEndIssue(day, new Date(), zone);
  const seats = giftSeatsOf(people);
  const ready =
    target !== null &&
    plan !== "" &&
    seats !== "invalid" &&
    issue === null &&
    !(until && day === "") &&
    !pending;
  /** The code of what the backend refused of one field, as one of the two texts of a wrong day. */
  const refused = (field: string): string | undefined => {
    const code = issues.find((item) => item.field === field)?.code;
    if (code === undefined) return undefined;
    return t(code === "out_of_range" ? "errors.past" : "errors.invalid");
  };
  const dayError = issue === null ? refused("current_period_end") : t(`errors.${issue}`);
  const lengthError = until ? undefined : (refused("forever") ?? refused("current_period_end"));
  const beside = (until && dayError !== undefined) || lengthError !== undefined;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("giveDialog.title")}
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
              if (target === null || seats === "invalid") return;
              run(() => giveSubscriptionAction(target.kind, target.id, plan, length, day, seats));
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
      {seatsOn ? <GiftSeats value={people} onChange={setPeople} /> : null}
      <Field label={gift("length")} {...help("length", gift("length"))} error={lengthError}>
        {(control) => (
          <RadioGroup
            {...control}
            label={gift("length")}
            value={length}
            onValueChange={(next) => {
              if (isGiftLength(next)) setLength(next);
            }}
            options={GIFT_LENGTHS.map((value) => ({
              value,
              label: gift(`lengths.${value}`),
              hint: gift(`lengthHints.${value}`),
            }))}
          />
        )}
      </Field>
      {until ? (
        <Field
          label={t("extendDialog.day")}
          {...help("until", t("extendDialog.day"))}
          error={dayError}
          required
        >
          {(control) => (
            <DatePicker
              {...control}
              value={day}
              onValueChange={setDay}
              invalid={dayError !== undefined}
            />
          )}
        </Field>
      ) : null}
      <p className="m-0 text-[13px] text-muted" data-testid="gift-note">
        {single ? gift("noteUser") : gift("note")}
      </p>
      <Failure text={beside ? undefined : failure} />
    </Dialog>
  );
}
