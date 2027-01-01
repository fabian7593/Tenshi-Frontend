"use client";

import { Send } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useTransition } from "react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  InfoTip,
  StatCard,
  toast,
} from "@/components/ui";
import { sendTestEmailAction } from "../actions";
import type { EmailSettings, EmailState } from "../dal/email";

const TONE: Record<EmailState, "success" | "danger" | "warning" | "neutral"> = {
  connected: "success",
  not_configured: "danger",
  log: "warning",
  outbox: "neutral",
};

const PROVIDERS = new Set(["smtp", "brevo", "resend", "log", "outbox", "custom"]);

/** One line of the card: its name, an (i) that says what it means, and its value in words. */
function Row({ label, help, children }: { label: string; help: string; children: string }) {
  const t = useTranslations("email.status");
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[minmax(0,14rem)_1fr] sm:gap-4">
      <dt className="flex items-center gap-1.5 text-[13px] font-medium text-muted">
        {label}
        <InfoTip label={t("helpLabel", { name: label })} help={help} />
      </dt>
      <dd className="m-0 min-w-0 break-words text-sm">{children}</dd>
    </div>
  );
}

/** Whether the emails of the platform go out, in words, with "Send a test email". Never a secret. */
export function EmailStatus({ settings }: { settings: EmailSettings }) {
  const t = useTranslations("email.status");
  const format = useFormatter();
  const [pending, startTransition] = useTransition();
  const provider = PROVIDERS.has(settings.provider)
    ? t(`provider.${settings.provider}`)
    : settings.provider;
  const yesNo = (value: boolean) => (value ? t("yes") : t("no"));
  const number = (value: number) => format.number(value);

  const test = () => {
    startTransition(async () => {
      const result = await sendTestEmailAction();
      if (!result.ok) {
        const key =
          result.error === "forbidden" || result.error === "rateLimited"
            ? result.error
            : "unavailable";
        toast({ tone: "danger", title: t(`test.error.${key}`) });
        return;
      }
      if (!result.sent) {
        // Without a mail server nothing can go out: say that, not that the service refused it
        toast({
          tone: "danger",
          title:
            result.state === "not_configured" ? t("test.done.not_configured") : t("test.refused"),
        });
        return;
      }
      toast({
        tone: result.state === "connected" ? "success" : "info",
        title: t(`test.done.${result.state}`, { to: result.to }),
      });
    });
  };

  return (
    <Card data-testid="email-status">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>{t("title")}</CardTitle>
            <Badge tone={TONE[settings.state]}>{t(`state.${settings.state}.label`)}</Badge>
          </div>
          <Button variant="secondary" loading={pending} onClick={test}>
            <Send aria-hidden="true" className="size-4" />
            {t("test.action")}
          </Button>
        </div>
        <p className="text-sm text-muted">{t(`state.${settings.state}.body`, { provider })}</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <dl className="m-0 divide-y divide-border">
          <Row label={t("fields.provider")} help={t("fields.providerHelp")}>
            {provider}
          </Row>
          <Row label={t("fields.from")} help={t("fields.fromHelp")}>
            {settings.from === "" ? t("fields.fromNone") : settings.from}
          </Row>
          <Row label={t("fields.queue")} help={t("fields.queueHelp")}>
            {yesNo(settings.queue)}
          </Row>
          <Row label={t("fields.bounces")} help={t("fields.bouncesHelp")}>
            {yesNo(settings.tracksBounces)}
          </Row>
          <Row label={t("fields.consent")} help={t("fields.consentHelp")}>
            {settings.newsletter
              ? t("fields.consentNews")
              : settings.consent === null
                ? t("fields.consentAll")
                : t("fields.consentOnly", { consent: settings.consent })}
          </Row>
        </dl>
        <section aria-labelledby="email-since-start" className="flex flex-col gap-3">
          <h3 id="email-since-start" className="flex items-center gap-1.5 text-sm font-semibold">
            {t("since.title")}
            <InfoTip label={t("helpLabel", { name: t("since.title") })} help={t("since.help")} />
          </h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard label={t("since.sent")} value={number(settings.sinceStart.sent)} />
            <StatCard label={t("since.failed")} value={number(settings.sinceStart.failed)} />
            <StatCard
              label={t("since.notSent")}
              value={number(settings.sinceStart.notSent)}
              caption={t("since.notSentCaption")}
            />
          </div>
        </section>
        <section aria-labelledby="email-news" className="flex flex-col gap-3">
          <h3 id="email-news" className="flex items-center gap-1.5 text-sm font-semibold">
            {t("people.title")}
            <InfoTip label={t("helpLabel", { name: t("people.title") })} help={t("people.help")} />
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label={t("people.subscribed")} value={number(settings.people.subscribed)} />
            <StatCard
              label={t("people.unsubscribed")}
              value={number(settings.people.unsubscribed)}
            />
            <StatCard label={t("people.bounced")} value={number(settings.people.bounced)} />
            <StatCard label={t("people.complained")} value={number(settings.people.complained)} />
          </div>
        </section>
      </CardContent>
    </Card>
  );
}
