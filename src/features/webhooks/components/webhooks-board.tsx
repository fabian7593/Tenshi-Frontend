"use client";

import { FileSpreadsheet, MessageSquare, Plus, Server, Webhook } from "lucide-react";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useState, useTransition } from "react";
import {
  Button,
  ConfirmDialog,
  CopyField,
  Dialog,
  EmptyState,
  Field,
  toast,
} from "@/components/ui";
import {
  deleteDestinationAction,
  rotateSecretAction,
  updateDestinationAction,
  type Answer,
} from "../actions/webhooks";
import { destinationName, type DestinationView, type WebhooksView } from "../rules";
import { useWebhookText } from "../use-webhook-text";
import { DeliveriesSheet } from "./deliveries-sheet";
import { DestinationCard } from "./destination-card";
import { DestinationDialog } from "./destination-dialog";
import { TestDialog } from "./test-dialog";

const EXAMPLES = [
  { key: "sheet", icon: FileSpreadsheet },
  { key: "chat", icon: MessageSquare },
  { key: "server", icon: Server },
] as const;

type Open =
  | { kind: "add" }
  | { kind: "edit"; destination: DestinationView }
  | { kind: "test"; destination: DestinationView }
  | { kind: "deliveries"; destination: DestinationView }
  | { kind: "rotate"; destination: DestinationView }
  | { kind: "secret"; destination: DestinationView; secret: string }
  | { kind: "delete"; destination: DestinationView };

/**
 * The destinations of this place (a company, the platform, or a person), with "Add a destination" as the one main
 * action. Empty, it says what webhooks are for with three examples. Without webhooks in the plan, it offers "Change
 * plan" and still lists what exists.
 */
export function WebhooksBoard({
  view,
  platform,
  billing,
}: {
  view: WebhooksView;
  platform: boolean;
  /** The app sells plans: "Change plan" leads somewhere. */
  billing: boolean;
}) {
  const t = useTranslations("webhooks");
  const text = useWebhookText(view.events);
  const router = useRouter();
  const [open, setOpen] = useState<Open | null>(null);
  const [pending, start] = useTransition();
  const refresh = useCallback(() => {
    router.refresh();
  }, [router]);
  const { destinations, limits } = view;
  const full = limits.used >= limits.max;
  const inPlan = view.state === "on";

  const act = (work: () => Promise<Answer<unknown>>, done: string) => {
    start(async () => {
      const answer = await work();
      if (answer.ok === true) {
        toast({ tone: "success", title: done });
        router.refresh();
      } else toast({ tone: "danger", title: text.errorText(answer.view) });
    });
  };

  const turn = (destination: DestinationView, active: boolean) => {
    act(
      () => updateDestinationAction(platform, destination.id, { is_active: active }),
      active ? t("pause.resumed") : t("pause.paused"),
    );
  };

  const rotate = (destination: DestinationView) => {
    start(async () => {
      const answer = await rotateSecretAction(platform, destination.id);
      if (answer.ok === true) setOpen({ kind: "secret", destination, secret: answer.value });
      else {
        setOpen(null);
        toast({ tone: "danger", title: text.errorText(answer.view) });
      }
    });
  };

  const remove = (destination: DestinationView) => {
    start(async () => {
      const answer = await deleteDestinationAction(platform, destination.id);
      setOpen(null);
      if (answer.ok === true) {
        toast({ tone: "success", title: t("delete.done") });
        router.refresh();
      } else toast({ tone: "danger", title: text.errorText(answer.view) });
    });
  };

  const add = (
    <Button
      variant="primary"
      disabled={full}
      onClick={() => {
        setOpen({ kind: "add" });
      }}
      data-testid="webhook-add"
    >
      <Plus aria-hidden />
      {t("add")}
    </Button>
  );

  return (
    <div className="flex flex-col gap-5" data-testid="webhooks-board">
      {inPlan ? null : (
        <EmptyState
          icon={Webhook}
          title={t("notInPlan.title")}
          description={t("notInPlan.description")}
          action={
            billing ? (
              <Button asChild variant="primary">
                <Link href="/billing/plans" data-testid="webhook-change-plan">
                  {t("notInPlan.changePlan")}
                </Link>
              </Button>
            ) : undefined
          }
        />
      )}
      {inPlan && destinations.length === 0 ? (
        <EmptyState
          icon={Webhook}
          title={t("empty.title")}
          description={t("empty.description")}
          action={
            <div className="flex flex-col items-center gap-4">
              {add}
              <div className="flex flex-col gap-2 text-start">
                <p className="m-0 text-sm font-semibold">{t("empty.examplesTitle")}</p>
                <ul
                  className="m-0 flex list-none flex-col gap-2 p-0"
                  data-testid="webhook-examples"
                >
                  {EXAMPLES.map(({ key, icon: Icon }) => (
                    <li key={key} className="flex items-start gap-2 text-sm text-muted">
                      <Icon className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
                      {/* A company hears of its own payments only: its example is a message of a visitor */}
                      {t(`empty.${key === "sheet" && !platform ? "sheetCompany" : key}`)}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          }
        />
      ) : null}
      {destinations.length === 0 ? null : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="m-0 text-sm text-muted" data-testid="webhook-limit">
              {full ? t("limitReached") : t("limit", { used: limits.used, max: limits.max })}
            </p>
            {inPlan ? add : null}
          </div>
          <ul
            className="m-0 grid list-none gap-3 p-0 lg:grid-cols-2"
            data-testid="webhook-destinations"
          >
            {destinations.map((destination) => (
              <li key={destination.id} className="flex">
                <DestinationCard
                  destination={destination}
                  events={view.events}
                  pending={pending}
                  onTurn={(active) => {
                    turn(destination, active);
                  }}
                  onDeliveries={() => {
                    setOpen({ kind: "deliveries", destination });
                  }}
                  onTest={() => {
                    setOpen({ kind: "test", destination });
                  }}
                  onEdit={() => {
                    setOpen({ kind: "edit", destination });
                  }}
                  onSecret={() => {
                    setOpen({ kind: "rotate", destination });
                  }}
                  onDelete={() => {
                    setOpen({ kind: "delete", destination });
                  }}
                />
              </li>
            ))}
          </ul>
        </>
      )}

      {open?.kind === "add" || open?.kind === "edit" ? (
        <DestinationDialog
          editing={open.kind === "edit" ? open.destination : null}
          groups={view.groups}
          events={view.events}
          limits={limits}
          platform={platform}
          onClose={() => {
            setOpen(null);
          }}
        />
      ) : null}
      {open?.kind === "test" ? (
        <TestDialog
          destination={open.destination}
          limits={limits}
          platform={platform}
          onEdit={() => {
            setOpen({ kind: "edit", destination: open.destination });
          }}
          onEnded={refresh}
          onClose={() => {
            setOpen(null);
          }}
        />
      ) : null}
      {open?.kind === "deliveries" ? (
        <DeliveriesSheet
          destination={open.destination}
          events={view.events}
          platform={platform}
          onClose={() => {
            setOpen(null);
          }}
        />
      ) : null}
      {open?.kind === "rotate" ? (
        <ConfirmDialog
          open
          onOpenChange={(next) => {
            if (!next) setOpen(null);
          }}
          title={t("secret.confirmTitle", { name: destinationName(open.destination) })}
          description={t("secret.confirmBody")}
          confirmLabel={t("secret.confirm")}
          cancelLabel={t("form.cancel")}
          pending={pending}
          onConfirm={() => {
            rotate(open.destination);
          }}
        />
      ) : null}
      {open?.kind === "secret" ? (
        <Dialog
          open
          onOpenChange={(next) => {
            if (!next) setOpen(null);
          }}
          title={t("secret.title", { name: destinationName(open.destination) })}
          footer={
            <Button
              variant="primary"
              onClick={() => {
                setOpen(null);
              }}
            >
              {t("form.done")}
            </Button>
          }
        >
          <Field
            label={t("secret.label")}
            hint={t("secret.once")}
            help={t("secret.help")}
            helpLabel={t("secret.helpLabel")}
          >
            {(control) => (
              <CopyField
                {...control}
                value={open.secret}
                copyLabel={t("secret.copy")}
                copiedLabel={t("secret.copied")}
              />
            )}
          </Field>
        </Dialog>
      ) : null}
      {open?.kind === "delete" ? (
        <ConfirmDialog
          open
          onOpenChange={(next) => {
            if (!next) setOpen(null);
          }}
          title={t("delete.title", { name: destinationName(open.destination) })}
          description={t("delete.body")}
          confirmLabel={t("delete.confirm")}
          cancelLabel={t("form.cancel")}
          pending={pending}
          onConfirm={() => {
            remove(open.destination);
          }}
        />
      ) : null}
    </div>
  );
}
