"use client";

import { RefreshCw } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import {
  Button,
  Card,
  CardContent,
  ConfirmDialog,
  InlineAlert,
  Progress,
  toast,
} from "@/components/ui";
import { useMoment } from "@/lib/i18n/use-moment";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { readSearchAction, rebuildSearchAction } from "../actions/search";
import {
  isMiniLm,
  lastMinutes,
  minutesLeft,
  modelName,
  pendingPieces,
  progressOf,
  type SearchView,
} from "../search-rules";
import { settled } from "../settled";
import { SearchFact } from "./search-fact";

/** How often the page asks how far it is, while the index is being rebuilt. */
const POLL_MS = 4000;

/** P20, the search by meaning: which model prepares the texts, how many pieces are ready, and rebuilding the index. */
export function SearchState({ initial, mayRebuild }: { initial: SearchView; mayRebuild: boolean }) {
  const t = useTranslations("aiPrompts.search");
  const format = useFormatter();
  const moment = useMoment();
  const errors = useErrorText();
  const [view, setView] = useState(initial);
  const [asking, setAsking] = useState(false);
  const [failure, setFailure] = useState<ErrorView | null>(null);
  const [pending, start] = useTransition();
  const rebuilding = view.state === "rebuilding";

  useEffect(() => {
    if (!rebuilding) return;
    let gone = false;
    const timer = setInterval(() => {
      readSearchAction()
        .then((answer) => {
          if (!gone && answer.ok === true) setView(answer.search);
        })
        .catch(() => {
          // Without connection the last numbers stay; the next question tries again
        });
    }, POLL_MS);
    return () => {
      gone = true;
      clearInterval(timer);
    };
  }, [rebuilding]);

  const number = (value: number) => format.number(value);
  const waiting = pendingPieces(view);
  const left = minutesLeft(view);
  const last = lastMinutes(view);
  const rebuild = () => {
    setFailure(null);
    start(async () => {
      const answer = await settled(rebuildSearchAction());
      if (answer.ok !== true) {
        setFailure(answer.view);
        return;
      }
      setView(answer.search);
      setAsking(false);
      toast({ tone: "success", title: t("started") });
    });
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <SearchFact
          id="model"
          name={t("model.title")}
          value={isMiniLm(view.model) ? "MiniLM" : modelName(view.model)}
          detail={t(`model.${view.engine}`)}
          help={t("model.help")}
        />
        <SearchFact
          id="ready"
          name={t("ready.title")}
          value={number(view.vectors)}
          detail={
            view.finishedAt === null
              ? t("ready.detail")
              : t("ready.since", {
                  date: moment(view.finishedAt, { dateStyle: "medium" }),
                })
          }
          help={t("ready.help")}
        />
        <SearchFact
          id="pending"
          name={t("pending.title")}
          value={waiting === null ? "—" : number(waiting)}
          detail={t(
            waiting === null
              ? "pending.unknown"
              : waiting === 0
                ? "pending.none"
                : "pending.detail",
          )}
          help={t("pending.help")}
        />
      </div>
      {view.engine === "trial" ? <InlineAlert tone="warning">{t("trial")}</InlineAlert> : null}
      <Card>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="m-0 text-base font-semibold">{t("index.title")}</h2>
            <p className="m-0 text-sm text-muted">{t("index.body")}</p>
          </div>
          {rebuilding ? (
            <div className="flex flex-col gap-2" data-testid="search-progress">
              <Progress label={t("index.progress")} value={progressOf(view)} showValue />
              <p className="m-0 text-sm" role="status">
                {view.total === 0
                  ? t("index.counting")
                  : t("index.running", { done: number(view.done), total: number(view.total) })}
                {left === null ? "" : ` ${t("index.left", { minutes: left })}`}
              </p>
              <p className="m-0 text-[13px] text-muted">{t("index.background")}</p>
            </div>
          ) : view.state === "failed" ? (
            <InlineAlert tone="danger">
              {t("index.failed", { done: number(view.done), total: number(view.total) })}
            </InlineAlert>
          ) : view.state === "never" ? (
            <InlineAlert tone="info">{t("index.never")}</InlineAlert>
          ) : null}
          {mayRebuild && !rebuilding ? (
            <Button
              className="self-start"
              onClick={() => {
                setFailure(null);
                setAsking(true);
              }}
              data-testid="search-rebuild"
            >
              <RefreshCw aria-hidden="true" />
              {t("index.rebuild")}
            </Button>
          ) : null}
        </CardContent>
      </Card>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={t("confirm.title")}
        description={t("confirm.body")}
        confirmLabel={t("index.rebuild")}
        cancelLabel={t("confirm.cancel")}
        confirmVariant="primary"
        pending={pending}
        error={failure === null ? undefined : errors.text(failure)}
        onConfirm={rebuild}
      >
        <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5 text-sm">
          <li>{t("confirm.meanwhile")}</li>
          <li>{last === null ? t("confirm.time") : t("confirm.lastTime", { minutes: last })}</li>
          {view.engine === "provider" ? <li>{t("confirm.cost")}</li> : null}
        </ul>
      </ConfirmDialog>
    </div>
  );
}
