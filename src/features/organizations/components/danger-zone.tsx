"use client";

import { AlertTriangle, CalendarDays, CreditCard, Database, Users } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState, useTransition, type ReactNode } from "react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  cn,
  ConfirmDialog,
  Field,
  InlineAlert,
  Input,
} from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { ClosePreview } from "../dal/company";
import type { CompanyState } from "../schemas";

export interface DangerActions {
  close: (typed: string) => Promise<CompanyState>;
  undo: () => Promise<CompanyState>;
  leave: () => Promise<CompanyState>;
}

/** One line of what closing does: an icon and a sentence; the loss of credits is a warning. */
function Effect({
  icon,
  warn = false,
  children,
}: {
  icon: ReactNode;
  warn?: boolean;
  children: ReactNode;
}) {
  return (
    <li
      className={cn(
        "flex items-start gap-3 rounded-md border bg-surface px-3 py-2.5 text-sm",
        warn ? "border-warning/50" : "border-border",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "mt-px grid size-[22px] shrink-0 place-items-center rounded-full [&_svg]:size-3.5",
          warn ? "bg-warning/15 text-warning" : "bg-surface-2 text-muted",
        )}
      >
        {icon}
      </span>
      <span>{children}</span>
    </li>
  );
}

/**
 * Danger zone of a company: close it (who holds `organization.close`) and leave it (any member but the owner). Closing shows what it
 * does first (the preview of the backend) beside a card that asks to type the name, in line, no dialog. When the
 * closing is only scheduled it shows as a card with the days left and the button that undoes it (the banner on every
 * page has the same button).
 */
export function DangerZone({
  companyName,
  preview,
  previewFailed,
  daysLeft,
  canClose,
  canLeave,
  actions,
}: {
  companyName: string;
  preview: ClosePreview | null;
  previewFailed: boolean;
  /** Whole days until a scheduled closing (computed on the server, so the page renders the same everywhere). */
  daysLeft: number | null;
  canClose: boolean;
  /** The owner does not leave: it hands the company over or closes it (as the approved mockup draws it). */
  canLeave: boolean;
  actions: DangerActions;
}) {
  const t = useTranslations("organizations.danger");
  const ui = useTranslations("ui");
  const errors = useErrorText();
  const format = useFormatter();
  const [leaving, setLeaving] = useState(false);
  const [typed, setTyped] = useState("");
  const [pending, startTransition] = useTransition();
  const [failure, setFailure] = useState<CompanyState["view"]>(undefined);
  const dateOf = (iso: string | null | undefined): string =>
    iso === null || iso === undefined ? "" : format.dateTime(new Date(iso), { dateStyle: "long" });
  const shortDateOf = (iso: string | null | undefined): string =>
    iso === null || iso === undefined
      ? ""
      : format.dateTime(new Date(iso), { dateStyle: "medium" });

  const run = (task: () => Promise<CompanyState>, done?: () => void) => {
    startTransition(async () => {
      const result = await task();
      setFailure(result.view);
      done?.();
    });
  };

  const scheduled = preview?.alreadyScheduled === true;
  const atPeriodEnd = preview?.closing === "at_period_end";
  const matches = typed.trim() === companyName.trim();
  return (
    <div className="flex flex-col gap-5">
      {failure === undefined ? null : (
        <InlineAlert tone="danger">{errors.text(failure)}</InlineAlert>
      )}

      {canClose ? (
        previewFailed || preview === null ? (
          <InlineAlert tone="warning">{t("close.previewFailed")}</InlineAlert>
        ) : scheduled ? (
          <Card className="max-w-[560px]" data-testid="close-scheduled">
            <CardContent className="flex flex-col items-start gap-3">
              <Badge tone="warning">{t("close.badge")}</Badge>
              <h3 className="m-0 text-base font-semibold">
                {t("close.scheduledTitle", {
                  name: companyName,
                  date: shortDateOf(preview.closesAt),
                })}
              </h3>
              <p className="m-0 text-sm text-muted">
                {daysLeft === null
                  ? t("close.scheduledNoDays")
                  : t("close.scheduledBody", { count: daysLeft })}
              </p>
              <Button
                variant="primary"
                loading={pending}
                onClick={() => {
                  setFailure(undefined);
                  run(actions.undo);
                }}
              >
                {t("close.undo")}
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,.9fr)]">
            <Card>
              <CardHeader>
                <CardTitle>{t("close.title", { name: companyName })}</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="m-0 flex list-none flex-col gap-2 p-0" data-testid="close-effects">
                  <Effect icon={<CalendarDays />}>
                    {atPeriodEnd
                      ? t("close.effect.later", { date: dateOf(preview.closesAt) })
                      : t("close.effect.now")}
                  </Effect>
                  {atPeriodEnd ? (
                    <Effect icon={<CreditCard />}>{t("close.effect.charges")}</Effect>
                  ) : null}
                  <Effect icon={<Users />}>
                    {atPeriodEnd
                      ? t("close.effect.membersLater", {
                          count: preview.membersLosingAccess,
                          date: shortDateOf(preview.closesAt),
                        })
                      : t("close.effect.membersNow", { count: preview.membersLosingAccess })}
                  </Effect>
                  {preview.creditsLost === null || preview.creditsLost === 0 ? null : (
                    <Effect icon={<AlertTriangle />} warn>
                      {t("close.effect.credits", { count: preview.creditsLost })}
                    </Effect>
                  )}
                  <Effect icon={<Database />}>{t("close.effect.data")}</Effect>
                </ul>
              </CardContent>
            </Card>
            <Card>
              <CardContent>
                <form
                  className="flex flex-col gap-3"
                  noValidate
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!matches || pending) return;
                    setFailure(undefined);
                    run(() => actions.close(typed));
                  }}
                >
                  <Field label={ui("typeToConfirm", { text: companyName })}>
                    {(control) => (
                      <Input
                        {...control}
                        value={typed}
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        onChange={(event) => {
                          setTyped(event.target.value);
                        }}
                      />
                    )}
                  </Field>
                  <Button type="submit" variant="danger" loading={pending} disabled={!matches}>
                    {atPeriodEnd
                      ? t("close.scheduleFor", { date: shortDateOf(preview.closesAt) })
                      : t("close.now")}
                  </Button>
                  <p className="m-0 text-xs text-muted">
                    {atPeriodEnd
                      ? t("close.canUndo", { date: shortDateOf(preview.closesAt) })
                      : t("close.cannotUndo")}
                  </p>
                </form>
              </CardContent>
            </Card>
          </div>
        )
      ) : null}

      {canLeave ? (
        <Card className="max-w-[560px]">
          <CardHeader>
            <CardTitle>{t("leave.title")}</CardTitle>
            <p className="text-sm text-muted">{t("leave.body")}</p>
          </CardHeader>
          <CardContent>
            <Button
              variant="danger"
              onClick={() => {
                setFailure(undefined);
                setLeaving(true);
              }}
            >
              {t("leave.button")}
            </Button>
          </CardContent>
        </Card>
      ) : null}
      {canLeave ? (
        <ConfirmDialog
          open={leaving}
          onOpenChange={setLeaving}
          title={t("leave.confirmTitle", { name: companyName })}
          description={t("leave.confirmBody")}
          confirmLabel={t("leave.confirm")}
          cancelLabel={t("cancel")}
          pending={pending}
          onConfirm={() => {
            run(actions.leave, () => {
              setLeaving(false);
            });
          }}
        />
      ) : null}
    </div>
  );
}
