"use client";

import { Clock, History, MoreVertical, Pencil, Play, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  Badge,
  Button,
  Card,
  CardContent,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  IconButton,
  InlineAlert,
  Switch,
} from "@/components/ui";
import { isRunning, KINDS, type ScheduleView } from "../rules";
import { useScheduleText } from "../use-schedule-text";
import { RunLine } from "./run-line";

/** The values of the blanks, so two schedules of the same task are told apart. */
const valuesOf = (schedule: ScheduleView): string =>
  Object.values(schedule.options.values).filter(Boolean).join(" · ");

/** One schedule: what, when, its next time, how the last one went, and its switch and menu. */
export function ScheduleCard({
  schedule,
  credits,
  pending,
  onTurn,
  onEdit,
  onRun,
  onHistory,
  onDelete,
}: {
  schedule: ScheduleView;
  /** The app counts credits. */
  credits: boolean;
  pending: boolean;
  onTurn: (active: boolean) => void;
  /** null: something this web does not know how to write. */
  onEdit: (() => void) | null;
  onRun: () => void;
  onHistory: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("schedules.card");
  const kinds = useTranslations("schedules.kind");
  const text = useScheduleText();
  const kind = KINDS.find((name) => name === schedule.kind) ?? "other";
  const { title, last, options } = schedule;
  const values = valuesOf(schedule);
  return (
    <Card className="flex w-full flex-col" data-testid={`schedule-${schedule.id}`}>
      <CardContent className="flex flex-1 flex-col gap-3">
        <div className="flex items-start gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 className="m-0 text-base font-semibold [overflow-wrap:anywhere]">{title}</h2>
            {values === "" ? null : (
              <p className="m-0 line-clamp-2 text-sm text-muted [overflow-wrap:anywhere]">
                {values}
              </p>
            )}
          </div>
          <Switch
            checked={schedule.active}
            label={t("switch", { title })}
            disabled={pending}
            onCheckedChange={onTurn}
          />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <IconButton
                label={t("options", { title })}
                variant="ghost"
                className="-mt-1.5 -me-2"
                data-testid={`schedule-${schedule.id}-more`}
              >
                <MoreVertical aria-hidden />
              </IconButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {onEdit === null ? null : (
                <DropdownMenuItem onSelect={onEdit}>
                  <Pencil aria-hidden />
                  {t("edit")}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={onHistory}>
                <History aria-hidden />
                {t("history")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onDelete}>
                <Trash2 aria-hidden />
                {t("delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className="flex items-start gap-2 text-sm">
          <Clock className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
          <div className="min-w-0">
            <p className="m-0 font-medium" data-testid="schedule-when">
              {text.when(schedule)}
            </p>
            <p className="m-0 text-muted" data-testid="schedule-next">
              {schedule.active && schedule.nextRunAt !== null
                ? t("next", { date: text.moment(schedule.nextRunAt, schedule.timeZone) })
                : t("off")}
              {" · "}
              {text.zone(schedule.timeZone)}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone={kind === "dashboard" ? "violet" : "accent"}>{kinds(kind)}</Badge>
          {credits && schedule.maxCredits !== null ? (
            <Badge>{t("atMost", { count: schedule.maxCredits })}</Badge>
          ) : null}
          {schedule.email ? (
            <Badge>
              {options.file === null
                ? t("email")
                : t("emailFile", { file: t(`file.${options.file}`) })}
            </Badge>
          ) : null}
        </div>
        {schedule.offReason === null ? null : (
          <InlineAlert tone="warning">{t(`offReason.${schedule.offReason}`)}</InlineAlert>
        )}
        <div className="mt-auto flex flex-wrap items-start justify-between gap-3 border-t border-border pt-3">
          <div className="min-w-0 flex-1 basis-40" data-testid="schedule-last">
            {last === null ? (
              <p className="m-0 text-sm text-muted">{t("never")}</p>
            ) : (
              <RunLine
                run={last}
                kind={schedule.kind}
                timeZone={schedule.timeZone}
                credits={credits}
              />
            )}
          </div>
          <Button
            size="sm"
            variant="secondary"
            disabled={pending || isRunning(last)}
            onClick={onRun}
            aria-label={t("runNowLabel", { title })}
            data-testid={`schedule-${schedule.id}-run`}
          >
            <Play aria-hidden />
            {t("runNow")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
