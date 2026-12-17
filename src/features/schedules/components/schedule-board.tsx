"use client";

import { CalendarClock, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useOptimistic, useState, useSyncExternalStore, useTransition } from "react";
import { Button, ConfirmDialog, EmptyState, InfoTip, toast } from "@/components/ui";
import { readBoardPeriod, type BoardPeriod } from "@/features/reports";
import {
  deleteScheduleAction,
  runScheduleAction,
  scheduleRunsAction,
  turnScheduleAction,
  type Answer,
} from "../actions/schedules";
import { SCHEDULES_HREF } from "../nav";
import {
  blankDraft,
  draftOf,
  isRunning,
  KINDS,
  type RunView,
  type SchedulesView,
  type ScheduleView,
  WRITE,
} from "../rules";
import { useScheduleError } from "../use-schedule-text";
import { HowItWorks } from "./how-it-works";
import { RunsDialog } from "./runs-dialog";
import { ScheduleCard } from "./schedule-card";
import { ScheduleDialog, type Target } from "./schedule-dialog";
import type { Writer } from "./what-fields";

/** How often one that is running is asked again, and for how long. */
const ASK_EVERY_MS = 4_000;
const ASK_TIMES = 90;

/** [schedules] with the one of [id] waiting its turn, until the server says how it goes. */
const withRunOf = (schedules: readonly ScheduleView[], id: string): readonly ScheduleView[] =>
  schedules.map((schedule) =>
    schedule.id === id
      ? {
          ...schedule,
          last: {
            id: "",
            status: "queued",
            reason: null,
            link: null,
            credits: 0,
            byHand: true,
            at: new Date().toISOString(),
          },
        }
      : schedule,
  );

const never = () => () => undefined;
const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const noZone = () => null;

/** What the button of a task or of a dashboard asked to schedule (`?new=`). */
export interface AskedSchedule {
  target: string;
  period: BoardPeriod | null;
}

/** P23, everything this person scheduled in this company, with the button to add one. */
export function ScheduleBoard({
  view,
  targets,
  credits,
  writer,
  asked,
}: {
  view: SchedulesView;
  targets: readonly Target[];
  credits: boolean;
  /** What they need to write here what they want done; null: they may not write tasks. */
  writer: Writer | null;
  asked: AskedSchedule | null;
}) {
  const t = useTranslations("schedules.board");
  const how = useTranslations("schedules.how");
  const errorText = useScheduleError();
  const router = useRouter();
  // The clock of who writes it: the browser knows it, the server does not
  const zone = useSyncExternalStore(never, browserZone, noZone);
  const [open, setOpen] = useState<ScheduleView | AskedSchedule | null>(asked);
  const [history, setHistory] = useState<{
    schedule: ScheduleView;
    runs: Promise<Answer<RunView[]>>;
  } | null>(null);
  const [deleting, setDeleting] = useState<ScheduleView | null>(null);
  const [pending, start] = useTransition();
  const { schedules, limits } = view;
  // "Run now" shows at once that it waits its turn, not when the page was read again
  const [shown, showRun] = useOptimistic(schedules, withRunOf);
  const running = schedules.find((schedule) => isRunning(schedule.last))?.id ?? null;

  useEffect(() => {
    if (running === null) return undefined;
    let times = 0;
    const timer = setInterval(() => {
      times += 1;
      if (times >= ASK_TIMES) clearInterval(timer);
      void scheduleRunsAction(running).then(
        (answer) => {
          if (answer.ok !== true || isRunning(answer.value[0] ?? null)) return;
          clearInterval(timer);
          router.refresh();
        },
        () => {
          // A question that did not arrive is asked again at the next one
        },
      );
    }, ASK_EVERY_MS);
    return () => {
      clearInterval(timer);
    };
  }, [running, router]);

  const act = (work: () => Promise<Answer>, done: string, first?: () => void) => {
    start(async () => {
      first?.();
      const result = await work();
      setDeleting(null);
      if (result.ok === true) {
        toast({ tone: "success", title: done });
        router.refresh();
      } else toast({ tone: "danger", title: errorText(result.view) });
    });
  };
  const close = () => {
    setOpen(null);
    // The window does not open again when the page is reloaded
    if (asked !== null) router.replace(SCHEDULES_HREF, { scroll: false });
  };
  const add = (
    <Button
      variant="primary"
      onClick={() => {
        setOpen({ target: writer === null ? "" : WRITE, period: null });
      }}
      data-testid="schedule-new"
    >
      <Plus aria-hidden />
      {t("new")}
    </Button>
  );
  const nothing = targets.length === 0 && writer === null;
  return (
    <div className="flex flex-col gap-6" data-testid="schedule-board">
      {schedules.length === 0 ? (
        <>
          <EmptyState
            icon={CalendarClock}
            title={t("empty.title")}
            description={t(nothing ? "empty.nothing" : "empty.description")}
            {...(nothing ? {} : { action: add })}
          />
          {nothing ? null : (
            <HowItWorks
              targets={targets}
              onPick={(target) => {
                setOpen({ target, period: null });
              }}
            />
          )}
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="m-0 flex items-center gap-1 text-sm text-muted">
              {t("count", { count: schedules.length, max: limits.mine })}
              <InfoTip label={how("label")} help={how("alone.text")} />
            </p>
            {schedules.length >= limits.mine || nothing ? null : add}
          </div>
          <ul className="m-0 grid list-none gap-3 p-0 lg:grid-cols-2">
            {shown.map((schedule) => (
              <li key={schedule.id} className="flex min-w-0">
                <ScheduleCard
                  schedule={schedule}
                  credits={credits}
                  pending={pending}
                  onTurn={(active) => {
                    act(
                      () => turnScheduleAction(schedule.id, active),
                      t(active ? "turnedOn" : "turnedOff"),
                    );
                  }}
                  onEdit={
                    KINDS.some((kind) => kind === schedule.kind) && !nothing
                      ? () => {
                          setOpen(schedule);
                        }
                      : null
                  }
                  onRun={() => {
                    act(
                      () => runScheduleAction(schedule.id),
                      t("started"),
                      () => {
                        showRun(schedule.id);
                      },
                    );
                  }}
                  onHistory={() => {
                    setHistory({ schedule, runs: scheduleRunsAction(schedule.id) });
                  }}
                  onDelete={() => {
                    setDeleting(schedule);
                  }}
                />
              </li>
            ))}
          </ul>
        </>
      )}
      {open === null || zone === null ? null : (
        <ScheduleDialog
          key={"id" in open ? open.id : `new ${open.target}`}
          id={"id" in open ? open.id : null}
          initial={
            "id" in open
              ? draftOf(
                  open,
                  readBoardPeriod({
                    period: open.options.period ?? undefined,
                    from: open.options.from ?? undefined,
                    to: open.options.to ?? undefined,
                  }),
                )
              : blankDraft(zone, limits.defaultCredits, open.target, open.period)
          }
          targets={targets}
          files={view.kinds.find((item) => item.kind === "dashboard")?.files ?? []}
          credits={credits ? { max: limits.maxCredits, whenEmpty: limits.defaultCredits } : null}
          writer={writer}
          onClose={close}
          onSaved={() => {
            close();
            router.refresh();
          }}
        />
      )}
      {history === null ? null : (
        <RunsDialog
          schedule={history.schedule}
          runs={history.runs}
          credits={credits}
          onClose={() => {
            setHistory(null);
          }}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(shown) => {
          if (!shown) setDeleting(null);
        }}
        title={t("deleteTitle", { title: deleting?.title ?? "" })}
        description={t("deleteBody")}
        confirmLabel={t("delete")}
        cancelLabel={t("cancel")}
        confirmVariant="danger"
        pending={pending}
        onConfirm={() => {
          if (deleting !== null) act(() => deleteScheduleAction(deleting.id), t("deleted"));
        }}
      />
    </div>
  );
}
