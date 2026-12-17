"use client";

import Link from "@/components/ui/link";
import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  InlineAlert,
  RadioGroup,
  toast,
} from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { retryAutoPayAction, saveAutoPayAction } from "../actions/auto-pay";
import {
  autoPayChanged,
  autoPayDraftOf,
  checkAutoPay,
  type AutoPayChoice,
  type AutoPayIssue,
  type AutoPayView,
} from "../auto-pay";
import type { PackView } from "../rules";
import { AutoPayFields } from "./auto-pay-fields";

const CHOICES: readonly AutoPayChoice[] = ["off", "top_up", "overage"];
const isChoice = (value: string): value is AutoPayChoice =>
  CHOICES.some((choice) => choice === value);

/**
 * "When the credits run out", the way Claude sells extra usage: stop the AI, buy a pack by itself with a most a month,
 * or use now and pay when the month ends up to a limit. Both ways charge the principal card, so without one that can
 * be charged by itself they wait, with a link to add it. A charge that failed pauses the AI until it is charged again.
 */
export function AutoPayCard({
  initial,
  packs,
}: {
  initial: AutoPayView;
  packs: readonly PackView[];
}) {
  const t = useTranslations("credits.wallet.autoPay");
  const format = useFormatter();
  const errors = useErrorText();
  const [view, setView] = useState(initial);
  const [saved, setSaved] = useState(() => autoPayDraftOf(initial, packs));
  const [draft, setDraft] = useState(saved);
  const [issues, setIssues] = useState<readonly AutoPayIssue[]>([]);
  const [pending, start] = useTransition();
  const cardReady = view.card?.chargeable === true;
  const on = view.active && view.mode !== null;
  const badge = !on || view.mode === null ? "off" : view.paused ? "paused" : view.mode;
  const usable = cardReady && packs.length > 0;

  const save = () => {
    const check = checkAutoPay(draft, view, packs);
    if (!check.ok) {
      setIssues(check.issues);
      return;
    }
    setIssues([]);
    start(async () => {
      const result = await saveAutoPayAction(check.body);
      if (result.ok === true) {
        const next = autoPayDraftOf(result.autoPay, packs);
        setView(result.autoPay);
        setSaved(next);
        setDraft(next);
        toast({ title: t("saved"), tone: "success" });
        return;
      }
      toast({ title: errors.text(result.view), tone: "danger" });
    });
  };

  const retry = () => {
    start(async () => {
      const result = await retryAutoPayAction();
      if (result.ok === true) {
        setView({ ...view, paused: false, pauseReason: null });
        toast({ title: t("retried"), tone: "success" });
        return;
      }
      toast({ title: errors.text(result.view), tone: "danger" });
    });
  };

  const status =
    !on || view.mode === null
      ? null
      : view.mode === "top_up"
        ? t("chargesThisMonth", {
            count: format.number(view.chargesThisMonth),
            max: format.number(view.maxPerMonth),
          })
        : view.owed > 0
          ? t("owed", { credits: format.number(view.owed) })
          : null;

  return (
    <Card id="when-out" className="mt-6 scroll-mt-24" data-testid="auto-pay">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          {t("title")}
          <Badge
            tone={badge === "off" ? "neutral" : badge === "paused" ? "warning" : "success"}
            data-testid="auto-pay-badge"
          >
            {t(`badge.${badge}`)}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="m-0 text-sm text-muted">{t("body")}</p>
        {view.paused ? (
          <InlineAlert tone="danger">
            <div className="flex flex-col items-start gap-2" data-testid="auto-pay-paused">
              <p className="m-0 font-semibold">{t("paused")}</p>
              <p className="m-0">{t("pausedBody")}</p>
              <Button variant="secondary" size="sm" disabled={pending} onClick={retry}>
                {t("retry")}
              </Button>
            </div>
          </InlineAlert>
        ) : null}
        {cardReady ? null : (
          <InlineAlert tone="info">
            <div className="flex flex-col items-start gap-2" data-testid="auto-pay-no-card">
              <p className="m-0">{t("noCard")}</p>
              <Button asChild variant="secondary" size="sm">
                <Link href="/billing/payment-methods">{t("addCard")}</Link>
              </Button>
            </div>
          </InlineAlert>
        )}
        <form
          className="flex max-w-2xl flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <RadioGroup
            label={t("choice")}
            name="auto-pay-mode"
            value={draft.mode}
            onValueChange={(mode) => {
              if (isChoice(mode)) setDraft({ ...draft, mode });
              setIssues([]);
            }}
            options={[
              { value: "off", label: t("off"), hint: t("offHint") },
              {
                value: "top_up",
                label: t("topUp"),
                hint: view.topUpAvailable ? t("topUpHint") : t("notOffered"),
                disabled: !view.topUpAvailable || !usable,
              },
              {
                value: "overage",
                label: t("overage"),
                hint: view.overageAvailable
                  ? t("overageHint")
                  : view.overagePlanMax > 0
                    ? t("notOffered")
                    : t("notInPlan"),
                disabled: !view.overageAvailable || !usable,
              },
            ]}
          />
          {draft.mode === "off" ? null : (
            <AutoPayFields
              draft={draft}
              view={view}
              packs={packs}
              issues={issues}
              onChange={setDraft}
            />
          )}
          {status === null ? null : (
            <p className="m-0 text-[13px] text-muted" data-testid="auto-pay-status">
              {status}
            </p>
          )}
          {cardReady && view.card?.last4 != null ? (
            <p className="m-0 text-[13px] text-muted">{t("card", { last4: view.card.last4 })}</p>
          ) : null}
          <div>
            <Button
              type="submit"
              variant="primary"
              disabled={pending || !autoPayChanged(draft, saved)}
            >
              {t("save")}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
