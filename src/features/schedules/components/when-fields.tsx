"use client";

import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { cn, Combobox, Field, InfoTip, Input, Select } from "@/components/ui";
import { useHelp } from "@/lib/i18n/use-help";
import { FREQUENCIES, WEEK, zoneName, type DraftProblem, type ScheduleDraft } from "../rules";
import { useScheduleText } from "../use-schedule-text";

const MONTH_DAYS = Array.from({ length: 31 }, (_, index) => String(index + 1));

/** The zones of this browser, and the one that is chosen even when the browser does not list it ("UTC"). */
const zonesWith = (chosen: string): string[] => {
  const zones = Intl.supportedValuesOf("timeZone");
  return zones.includes(chosen) ? zones : [chosen, ...zones];
};

/** When it runs: every day, some days of the week or a day of the month, at an hour. */
export function WhenFields({
  draft,
  problems,
  onChange,
}: {
  draft: ScheduleDraft;
  problems: readonly DraftProblem[];
  onChange: (change: Partial<ScheduleDraft>) => void;
}) {
  const t = useTranslations("schedules.form");
  const help = useHelp("schedules.help");
  const text = useScheduleText();
  const days = help("days", t("days"));
  const noDays = problems.includes("days");
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("frequency")} {...help("frequency", t("frequency"))}>
          {(control) => (
            <Select
              id={control.id}
              label={t("frequency")}
              value={draft.frequency}
              onValueChange={(value) => {
                const frequency = FREQUENCIES.find((name) => name === value);
                if (frequency !== undefined) onChange({ frequency });
              }}
              options={FREQUENCIES.map((name) => ({
                value: name,
                label: t(`frequencies.${name}`),
              }))}
            />
          )}
        </Field>
        <Field
          label={t("time")}
          required
          error={problems.includes("time") ? t("problem.time") : undefined}
          {...help("time", t("time"))}
        >
          {(control) => (
            <Input
              {...control}
              type="time"
              value={draft.time}
              invalid={problems.includes("time")}
              onChange={(event) => {
                onChange({ time: event.target.value });
              }}
              data-testid="schedule-time"
            />
          )}
        </Field>
      </div>
      {draft.frequency === "weekly" ? (
        <fieldset
          className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0"
          aria-describedby={noDays ? "schedule-days-problem" : undefined}
        >
          <legend className="mb-2 p-0 text-sm font-semibold">
            <span className="flex items-center gap-1.5">
              {t("days")}
              <InfoTip
                label={days.helpLabel}
                help={days.help}
                example={days.example}
                exampleLabel={days.exampleLabel}
              />
            </span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {WEEK.map((day) => {
              const on = draft.weekDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={on}
                  aria-label={text.dayName(day)}
                  onClick={() => {
                    onChange({
                      weekDays: on
                        ? draft.weekDays.filter((item) => item !== day)
                        : [...draft.weekDays, day],
                    });
                  }}
                  className={cn(
                    "h-10 min-w-12 cursor-pointer rounded-md border px-2.5 text-sm font-medium transition-colors duration-[var(--duration)]",
                    on
                      ? "border-accent bg-accent-soft text-accent"
                      : "border-border bg-surface-2 text-text hover:border-accent",
                  )}
                  data-testid={`schedule-day-${String(day)}`}
                >
                  {text.dayName(day, "short")}
                </button>
              );
            })}
          </div>
          {noDays ? (
            <p id="schedule-days-problem" role="alert" className="m-0 text-sm text-danger">
              {t("problem.days")}
            </p>
          ) : null}
        </fieldset>
      ) : null}
      {draft.frequency === "monthly" ? (
        <Field
          label={t("monthDay")}
          hint={draft.monthDay > 28 ? t("monthEndHint") : undefined}
          {...help("monthDay", t("monthDay"))}
        >
          {(control) => (
            <Select
              id={control.id}
              label={t("monthDay")}
              value={String(draft.monthDay)}
              onValueChange={(value) => {
                onChange({ monthDay: Number(value) });
              }}
              options={MONTH_DAYS.map((day) => ({ value: day, label: day }))}
            />
          )}
        </Field>
      ) : null}
    </>
  );
}

/** The clock the hour is written for: the one of this browser, until the person chooses another place. */
export function ZoneField({
  draft,
  onChange,
}: {
  draft: ScheduleDraft;
  onChange: (change: Partial<ScheduleDraft>) => void;
}) {
  const t = useTranslations("schedules.form");
  const help = useHelp("schedules.help");
  const zones = useMemo(
    () => zonesWith(draft.timeZone).map((zone) => ({ value: zone, label: zoneName(zone) })),
    [draft.timeZone],
  );
  return (
    <Field label={t("timeZone")} {...help("timeZone", t("timeZone"))}>
      {(control) => (
        <Combobox
          {...control}
          label={t("timeZone")}
          value={draft.timeZone}
          onValueChange={(timeZone) => {
            onChange({ timeZone });
          }}
          options={zones}
          searchPlaceholder={t("searchZone")}
          emptyText={t("nothingFound")}
        />
      )}
    </Field>
  );
}
